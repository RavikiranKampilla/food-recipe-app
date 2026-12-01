
const crypto = require('crypto')

// Generate 8 secure recovery codes
function generateRecoveryCodes() {
  const codes = []

  for (let i = 0; i < 8; i++) {
    const code = crypto.randomBytes(5).toString('hex').toUpperCase()
    codes.push(code)
  }

  return codes
}

// Hash recovery codes before storing them
function hashRecoveryCode(code) {
  return crypto
    .createHash('sha256')
    .update(code.trim().toUpperCase())
    .digest('hex')
}

module.exports = {
  generateRecoveryCodes,
  hashRecoveryCode
}
