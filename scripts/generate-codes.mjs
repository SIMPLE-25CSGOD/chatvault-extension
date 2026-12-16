import crypto from 'node:crypto'

const count = Number(process.argv[2] || 10)
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function checksum(seed) {
  let hash = 2166136261
  const input = `${seed.toUpperCase()}:CV2026VAULT`
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0).toString(36).toUpperCase() + '0000').slice(0, 4)
}

console.log(`# Generated ${count} ChatVault Pro License Keys`)
for (let i = 0; i < count; i++) {
  let seed = ''
  for (let j = 0; j < 4; j++) seed += alphabet[crypto.randomInt(0, alphabet.length)]
  console.log(`CVLT-PRO-${seed}-${checksum(seed)}`)
}
