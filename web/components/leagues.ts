import { LAMPORTS } from "@/lib/stake-rules";

export const sol = (lamports: number) => `${lamports / LAMPORTS} SOL`;
export const explorer = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
