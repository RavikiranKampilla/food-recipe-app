
const crypto = require('crypto')

const algorithm = 'aes-256-gcm'

function getEncryptionKey() {
  const key = process.env.TOTP_ENCRYPTION_KEY

  if (!key) {
    throw new Error('TOTP_ENCRYPTION_KEY is missing')
  }

  const encryptionKey = Buffer.from(key, 'hex')

  if (encryptionKey.length !== 32) {
    throw new Error('TOTP_ENCRYPTION_KEY must be 64 hexadecimal characters')
  }

  return encryptionKey
}

function encrypt(text) {
  const iv = crypto.randomBytes(12)

  const cipher = crypto.createCipheriv(
    algorithm,
    getEncryptionKey(),
    iv
  )

  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')

  const authTag = cipher.getAuthTag()

  return [
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted
  ].join(':')
}

function decrypt(encryptedText) {
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':')

  const decipher = crypto.createDecipheriv(
    algorithm,
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  )

  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'))

  let decrypted = decipher.update(encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')

  return decrypted
}

module.exports = {
  encrypt,
  decrypt
}
