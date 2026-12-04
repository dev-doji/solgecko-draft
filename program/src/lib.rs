//! SolGecko Draft league escrow (devnet).
//!
//! Stakes sit in an account only this program can move. The scoring authority decides who
//! won, but can only pay wallets that staked in that league, and must pay out the whole pot.
//! If it never settles, each player can take their own stake back after `refund_after`.

use solana_program::{
    account_info::{next_account_info, AccountInfo},
    clock::Clock,
    entrypoint::ProgramResult,
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    pubkey::Pubkey,
    rent::Rent,
    system_instruction, system_program,
    sysvar::Sysvar,
};

#[cfg(not(feature = "no-entrypoint"))]
solana_program::entrypoint!(process);

pub const MAX_PLAYERS: u8 = 10;
pub const LEAGUE_LEN: usize = 60;
pub const ENTRY_LEN: usize = 2;
const LEAGUE_TAG: u8 = 1;
const ENTRY_TAG: u8 = 2;

#[derive(Debug, PartialEq, Clone)]
pub struct League {
    pub authority: Pubkey,
    pub stake: u64,
    pub deadline: i64,
    pub refund_after: i64,
    pub players: u8,
    pub settled: bool,
}

impl League {
    pub fn pack(&self, out: &mut [u8]) {
        out[0] = LEAGUE_TAG;
        out[1..33].copy_from_slice(self.authority.as_ref());
        out[33..41].copy_from_slice(&self.stake.to_le_bytes());
        out[41..49].copy_from_slice(&self.deadline.to_le_bytes());
        out[49..57].copy_from_slice(&self.refund_after.to_le_bytes());
        out[57] = self.players;
        out[58] = self.settled as u8;
        out[59] = 0;
    }

    pub fn unpack(data: &[u8]) -> Result<Self, ProgramError> {
        if data.len() != LEAGUE_LEN || data[0] != LEAGUE_TAG {
            return Err(ProgramError::InvalidAccountData);
        }
        Ok(Self {
            authority: Pubkey::new_from_array(read(data, 1)?),
            stake: u64::from_le_bytes(read(data, 33)?),
            deadline: i64::from_le_bytes(read(data, 41)?),
            refund_after: i64::from_le_bytes(read(data, 49)?),
            players: data[57],
            settled: data[58] != 0,
        })
    }
}

fn read<const N: usize>(data: &[u8], at: usize) -> Result<[u8; N], ProgramError> {
    data.get(at..at + N)
        .and_then(|s| s.try_into().ok())
        .ok_or(ProgramError::InvalidInstructionData)
}

/// A payout must hand out exactly the pot.
pub fn check_payout(stake: u64, players: u8, amounts: &[u64]) -> Result<(), ProgramError> {
    let pot = stake.checked_mul(players as u64).ok_or(ProgramError::ArithmeticOverflow)?;
    let total = amounts
        .iter()
        .try_fold(0u64, |sum, &a| sum.checked_add(a))
        .ok_or(ProgramError::ArithmeticOverflow)?;
    if total != pot {
        return Err(ProgramError::InvalidInstructionData);
    }
    Ok(())
}

pub fn process(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let (&tag, rest) = data.split_first().ok_or(ProgramError::InvalidInstructionData)?;
    match tag {
        0 => create(program_id, accounts, rest),
        1 => join(program_id, accounts),
        2 => settle(program_id, accounts, rest),
        3 => refund(program_id, accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

/// Creates a program-owned account at a derived address, even if someone sent it lamports first.
fn create_pda<'a>(
    program_id: &Pubkey,
    payer: &AccountInfo<'a>,
    account: &AccountInfo<'a>,
    system: &AccountInfo<'a>,
    seeds: &[&[u8]],
    len: usize,
) -> ProgramResult {
    if !system_program::check_id(system.key) {
        return Err(ProgramError::IncorrectProgramId);
    }
    if account.owner != system.key || account.data_len() != 0 {
        return Err(ProgramError::AccountAlreadyInitialized);
    }
    let need = Rent::get()?.minimum_balance(len).saturating_sub(account.lamports());
    if need > 0 {
        invoke(
            &system_instruction::transfer(payer.key, account.key, need),
            &[payer.clone(), account.clone(), system.clone()],
        )?;
    }
    invoke_signed(
        &system_instruction::allocate(account.key, len as u64),
        &[account.clone(), system.clone()],
        &[seeds],
    )?;
    invoke_signed(
        &system_instruction::assign(account.key, program_id),
        &[account.clone(), system.clone()],
        &[seeds],
    )
}

fn load_league(program_id: &Pubkey, account: &AccountInfo) -> Result<League, ProgramError> {
    if account.owner != program_id {
        return Err(ProgramError::IncorrectProgramId);
    }
    League::unpack(&account.try_borrow_data()?)
}

/// accounts: host (signer, pays rent), league, system program
/// data: league id [16], authority [32], stake u64, deadline i64, refund_after i64
fn create(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let iter = &mut accounts.iter();
    let host = next_account_info(iter)?;
    let league = next_account_info(iter)?;
    let system = next_account_info(iter)?;
    if !host.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let id: [u8; 16] = read(data, 0)?;
    let state = League {
        authority: Pubkey::new_from_array(read(data, 16)?),
        stake: u64::from_le_bytes(read(data, 48)?),
        deadline: i64::from_le_bytes(read(data, 56)?),
        refund_after: i64::from_le_bytes(read(data, 64)?),
        players: 0,
        settled: false,
    };
    let now = Clock::get()?.unix_timestamp;
    if state.stake == 0 || state.deadline <= now || state.refund_after <= state.deadline {
        return Err(ProgramError::InvalidInstructionData);
    }
    let (address, bump) = Pubkey::find_program_address(&[b"league", &id], program_id);
    if address != *league.key {
        return Err(ProgramError::InvalidSeeds);
    }
    create_pda(program_id, host, league, system, &[b"league", &id, &[bump]], LEAGUE_LEN)?;
    state.pack(&mut league.try_borrow_mut_data()?);
    Ok(())
}

/// accounts: player (signer), league, entry, system program
fn join(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let iter = &mut accounts.iter();
    let player = next_account_info(iter)?;
    let league = next_account_info(iter)?;
    let entry = next_account_info(iter)?;
    let system = next_account_info(iter)?;
    if !player.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let mut state = load_league(program_id, league)?;
    if state.settled || Clock::get()?.unix_timestamp >= state.deadline || state.players >= MAX_PLAYERS {
        return Err(ProgramError::InvalidArgument);
    }
    let seeds: &[&[u8]] = &[b"entry", league.key.as_ref(), player.key.as_ref()];
    let (address, bump) = Pubkey::find_program_address(seeds, program_id);
    if address != *entry.key {
        return Err(ProgramError::InvalidSeeds);
    }
    // Fails if the entry exists, so a wallet can only stake once.
    create_pda(
        program_id,
        player,
        entry,
        system,
        &[b"entry", league.key.as_ref(), player.key.as_ref(), &[bump]],
        ENTRY_LEN,
    )?;
    entry.try_borrow_mut_data()?[0] = ENTRY_TAG;
    invoke(
        &system_instruction::transfer(player.key, league.key, state.stake),
        &[player.clone(), league.clone(), system.clone()],
    )?;
    state.players += 1;
    state.pack(&mut league.try_borrow_mut_data()?);
    Ok(())
}

fn check_entry(program_id: &Pubkey, league: &Pubkey, wallet: &Pubkey, entry: &AccountInfo) -> ProgramResult {
    let (address, _) = Pubkey::find_program_address(&[b"entry", league.as_ref(), wallet.as_ref()], program_id);
    if address != *entry.key || entry.owner != program_id {
        return Err(ProgramError::InvalidSeeds);
    }
    let data = entry.try_borrow_data()?;
    if data.len() != ENTRY_LEN || data[0] != ENTRY_TAG || data[1] != 0 {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(())
}

fn pay(from: &AccountInfo, to: &AccountInfo, amount: u64) -> ProgramResult {
    let rest = from.lamports().checked_sub(amount).ok_or(ProgramError::InsufficientFunds)?;
    let more = to.lamports().checked_add(amount).ok_or(ProgramError::ArithmeticOverflow)?;
    **from.try_borrow_mut_lamports()? = rest;
    **to.try_borrow_mut_lamports()? = more;
    Ok(())
}

/// accounts: authority (signer), league, then one (entry, wallet) pair per amount
/// data: one u64 per pair
fn settle(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let iter = &mut accounts.iter();
    let authority = next_account_info(iter)?;
    let league = next_account_info(iter)?;
    let mut state = load_league(program_id, league)?;
    if !authority.is_signer || *authority.key != state.authority {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let now = Clock::get()?.unix_timestamp;
    if state.settled || now < state.deadline || now >= state.refund_after {
        return Err(ProgramError::InvalidArgument);
    }
    if data.len() % 8 != 0 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let amounts: Vec<u64> = data
        .chunks_exact(8)
        .map(|c| u64::from_le_bytes(c.try_into().unwrap_or_default()))
        .collect();
    check_payout(state.stake, state.players, &amounts)?;
    for amount in amounts {
        let entry = next_account_info(iter)?;
        let wallet = next_account_info(iter)?;
        check_entry(program_id, league.key, wallet.key, entry)?;
        pay(league, wallet, amount)?;
    }
    state.settled = true;
    state.pack(&mut league.try_borrow_mut_data()?);
    Ok(())
}

/// accounts: player (signer), league, entry
fn refund(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let iter = &mut accounts.iter();
    let player = next_account_info(iter)?;
    let league = next_account_info(iter)?;
    let entry = next_account_info(iter)?;
    if !player.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let mut state = load_league(program_id, league)?;
    if state.settled || Clock::get()?.unix_timestamp < state.refund_after {
        return Err(ProgramError::InvalidArgument);
    }
    check_entry(program_id, league.key, player.key, entry)?;
    entry.try_borrow_mut_data()?[1] = 1; // refunded
    state.players = state.players.checked_sub(1).ok_or(ProgramError::ArithmeticOverflow)?;
    state.pack(&mut league.try_borrow_mut_data()?);
    pay(league, player, state.stake)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn league_round_trips() {
        let league = League {
            authority: Pubkey::new_from_array([7; 32]),
            stake: 50_000_000,
            deadline: 100,
            refund_after: 200,
            players: 3,
            settled: true,
        };
        let mut bytes = [0u8; LEAGUE_LEN];
        league.pack(&mut bytes);
        assert_eq!(League::unpack(&bytes).unwrap(), league);
        assert!(League::unpack(&[0u8; LEAGUE_LEN]).is_err());
    }

    #[test]
    fn payout_must_equal_the_pot() {
        assert!(check_payout(10, 3, &[30]).is_ok());
        assert!(check_payout(10, 3, &[10, 20]).is_ok());
        assert!(check_payout(10, 3, &[29]).is_err());
        assert!(check_payout(10, 3, &[31]).is_err());
        assert!(check_payout(10, 3, &[u64::MAX, 31]).is_err());
    }
}
