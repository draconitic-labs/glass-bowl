// drand's quicknet: a number every three seconds, signed by a group of organisations that can only
// make it together, and only once its time has come. One signature fits each round, so nobody can
// pick another number for it.
import { bls12_381 } from '@noble/curves/bls12-381.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

export const CHAIN = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';
const KEY = '83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a';
const DST = 'BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_';

// Is this the number for this round? The signature is checked against the group's public key.
export function genuine(round, random, signature) {
  try {
    const sig = hexToBytes(signature);
    if (bytesToHex(sha256(sig)) !== random) return false;
    const eight = new Uint8Array(8);
    new DataView(eight.buffer).setBigUint64(0, BigInt(round));
    const bls = bls12_381.shortSignatures;
    return bls.verify(sig, bls.hash(sha256(eight), DST), hexToBytes(KEY));
  } catch { return false; }
}
