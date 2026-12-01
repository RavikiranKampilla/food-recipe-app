const express = require('express')
const jwt = require('jsonwebtoken')
const speakeasy = require('speakeasy')
const QRCode = require('qrcode')
const { rateLimit } = require('express-rate-limit')

const User = require('../models/User')
const Recipe = require('../models/Recipe')
const firebaseAdmin = require('../config/firebaseAdmin')
const authMiddleware = require('../middleware/authMiddleware')
const { encrypt, decrypt } = require('../utils/encryption')
const {
  generateRecoveryCodes,
  hashRecoveryCode
} = require('../utils/recoveryCodes')

const router = express.Router()

// Sensitive actions: maximum 5 attempts per 15 minutes per IP.
const twoFactorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many verification attempts. Please try again in 15 minutes.'
  }
})

// Login/session attempts: maximum 10 per 15 minutes per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many login attempts. Please try again later.'
  }
})

function createAppSession(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing')
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      mfaVerified: true
    },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  )
}

function verifyTotp(user, code) {
  if (!user.totpSecretEncrypted) return false

  const secret = decrypt(user.totpSecretEncrypted)

  return speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token: String(code),
    window: 1
  })
}

// Check that Firebase password/provider re-authentication happened recently.
// The frontend must reauthenticate before calling the disable endpoint.
function hasRecentReauthentication(req) {
  const authTime = Number(req.firebaseAuth?.auth_time)

  if (!authTime || !Number.isFinite(authTime)) return false

  const ageInSeconds = Math.floor(Date.now() / 1000) - authTime

  return ageInSeconds >= 0 && ageInSeconds <= 5 * 60
}

// --------------------------------------------------
// SYNC USER
// --------------------------------------------------

router.post('/sync', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    res.json({
      message: 'User synced successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        totpEnabled: user.totpEnabled
      }
    })
  } catch (error) {
    console.error('User sync error:', error)
    res.status(500).json({ message: 'Unable to sync user' })
  }
})

// --------------------------------------------------
// GET 2FA STATUS
// --------------------------------------------------

router.get('/2fa/status', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('totpEnabled')

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    res.json({
      totpEnabled: Boolean(user.totpEnabled)
    })
  } catch (error) {
    console.error('2FA status error:', error)
    res.status(500).json({ message: 'Unable to get 2FA status' })
  }
})

// --------------------------------------------------
// START 2FA SETUP
// --------------------------------------------------

router.post('/2fa/setup', authMiddleware, twoFactorLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    if (user.totpEnabled) {
      return res.status(400).json({
        message: 'Two-factor authentication is already enabled'
      })
    }

    const secret = speakeasy.generateSecret({
      name: `RecipeBook (${user.email})`,
      issuer: 'RecipeBook',
      length: 20
    })

    user.totpPendingSecretEncrypted = encrypt(secret.base32)
    user.totpPendingExpiresAt = new Date(Date.now() + 10 * 60 * 1000)

    await user.save()

    const qrCode = await QRCode.toDataURL(secret.otpauth_url)

    res.json({
      message: 'Scan this QR code using Google Authenticator',
      qrCode
    })
  } catch (error) {
    console.error('2FA setup error:', error)
    res.status(500).json({
      message: 'Unable to set up two-factor authentication'
    })
  }
})

// --------------------------------------------------
// ENABLE 2FA
// --------------------------------------------------

router.post('/2fa/enable', authMiddleware, twoFactorLimiter, async (req, res) => {
  try {
    const { code } = req.body

    if (!/^\d{6}$/.test(String(code || ''))) {
      return res.status(400).json({
        message: 'Enter a valid 6-digit code'
      })
    }

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    if (user.totpEnabled) {
      return res.status(400).json({
        message: 'Two-factor authentication is already enabled'
      })
    }

    if (
      !user.totpPendingSecretEncrypted ||
      !user.totpPendingExpiresAt ||
      user.totpPendingExpiresAt < new Date()
    ) {
      return res.status(400).json({
        message: 'Setup expired. Please generate a new QR code.'
      })
    }

    const pendingSecret = decrypt(user.totpPendingSecretEncrypted)

    const verified = speakeasy.totp.verify({
      secret: pendingSecret,
      encoding: 'base32',
      token: String(code),
      window: 1
    })

    if (!verified) {
      return res.status(401).json({
        message: 'Incorrect authenticator code'
      })
    }

    const recoveryCodes = generateRecoveryCodes()

    user.totpSecretEncrypted = user.totpPendingSecretEncrypted
    user.totpEnabled = true
    user.totpPendingSecretEncrypted = null
    user.totpPendingExpiresAt = null
    user.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode)

    await user.save()

    res.json({
      message: 'Two-factor authentication enabled successfully',
      totpEnabled: true,
      recoveryCodes
    })
  } catch (error) {
    console.error('2FA enable error:', error)
    res.status(500).json({
      message: 'Unable to enable two-factor authentication'
    })
  }
})

// --------------------------------------------------
// REGENERATE RECOVERY CODES
// --------------------------------------------------

router.post(
  '/2fa/recovery-codes',
  authMiddleware,
  twoFactorLimiter,
  async (req, res) => {
    try {
      const { code } = req.body

      if (!/^\d{6}$/.test(String(code || ''))) {
        return res.status(400).json({
          message: 'Enter a valid 6-digit authenticator code'
        })
      }

      const user = await User.findById(req.user.id)

      if (!user) {
        return res.status(404).json({ message: 'User not found' })
      }

      if (!user.totpEnabled || !verifyTotp(user, code)) {
        return res.status(401).json({
          message: 'Authenticator code is incorrect or 2FA is not enabled'
        })
      }

      const recoveryCodes = generateRecoveryCodes()

      user.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode)
      await user.save()

      res.json({
        message: 'New recovery codes generated. Previous codes are no longer valid.',
        recoveryCodes
      })
    } catch (error) {
      console.error('Recovery-code generation error:', error)
      res.status(500).json({
        message: 'Unable to generate recovery codes'
      })
    }
  }
)

// --------------------------------------------------
// DISABLE 2FA
// Requires recent Firebase re-authentication + TOTP.
// --------------------------------------------------

router.post(
  '/2fa/disable',
  authMiddleware,
  twoFactorLimiter,
  async (req, res) => {
    try {
      const { code } = req.body

      if (!/^\d{6}$/.test(String(code || ''))) {
        return res.status(400).json({
          message: 'Enter a valid 6-digit authenticator code'
        })
      }

      // Firebase auth_time is refreshed after successful reauthentication.
      if (!hasRecentReauthentication(req)) {
        return res.status(401).json({
          message: 'Please confirm your password again before disabling 2FA.',
          requiresReauthentication: true
        })
      }

      const user = await User.findById(req.user.id)

      if (!user) {
        return res.status(404).json({ message: 'User not found' })
      }

      if (!user.totpEnabled) {
        return res.status(400).json({
          message: 'Two-factor authentication is already disabled'
        })
      }

      if (!verifyTotp(user, code)) {
        return res.status(401).json({
          message: 'Incorrect authenticator code'
        })
      }

      user.totpEnabled = false
      user.totpSecretEncrypted = null
      user.totpPendingSecretEncrypted = null
      user.totpPendingExpiresAt = null
      user.recoveryCodeHashes = []

      await user.save()

      res.json({
        message: 'Two-factor authentication disabled successfully',
        totpEnabled: false
      })
    } catch (error) {
      console.error('2FA disable error:', error)
      res.status(500).json({
        message: 'Unable to disable two-factor authentication'
      })
    }
  }
)

// --------------------------------------------------
// CREATE LOGIN SESSION
// --------------------------------------------------

router.post('/session', authMiddleware, loginLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    if (user.totpEnabled) {
      const { code, recoveryCode } = req.body

      if (recoveryCode) {
        const recoveryHash = hashRecoveryCode(recoveryCode)

        const updatedUser = await User.findOneAndUpdate(
          {
            _id: user._id,
            totpEnabled: true,
            recoveryCodeHashes: recoveryHash
          },
          {
            $pull: { recoveryCodeHashes: recoveryHash }
          },
          { returnDocument: 'after' }
        )

        if (!updatedUser) {
          return res.status(401).json({
            message: 'Invalid or already used recovery code',
            requiresTwoFactor: true
          })
        }

        const token = createAppSession(updatedUser)

        return res.json({
          message: 'Login successful using recovery code',
          token,
          user: {
            id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
            totpEnabled: updatedUser.totpEnabled
          },
          remainingRecoveryCodes: updatedUser.recoveryCodeHashes.length
        })
      }

      if (!/^\d{6}$/.test(String(code || ''))) {
        return res.status(401).json({
          message: 'MFA_REQUIRED',
          requiresTwoFactor: true
        })
      }

      if (!verifyTotp(user, code)) {
        return res.status(401).json({
          message: 'Incorrect authenticator code',
          requiresTwoFactor: true
        })
      }
    }

    const token = createAppSession(user)

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        totpEnabled: user.totpEnabled
      }
    })
  } catch (error) {
    console.error('App session error:', error)
    res.status(500).json({
      message: 'Unable to create login session'
    })
  }
})

// --------------------------------------------------
// DELETE ACCOUNT
// --------------------------------------------------

router.delete('/delete-account', authMiddleware, async (req, res) => {
  try {
    const appSession = req.headers['x-app-session']

    if (!appSession) {
      return res.status(401).json({
        message: 'A verified application session is required'
      })
    }

    const decodedSession = jwt.verify(
      appSession,
      process.env.JWT_SECRET
    )

    if (
      decodedSession.mfaVerified !== true ||
      decodedSession.userId !== req.user.id
    ) {
      return res.status(401).json({
        message: 'Please complete login verification again'
      })
    }

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    const firebaseUid = user.firebaseUid
    const recipeIds = await Recipe.find({
      user: user._id
    }).distinct('_id')

    await Recipe.deleteMany({ user: user._id })

    if (recipeIds.length) {
      await User.updateMany(
        { favourites: { $in: recipeIds } },
        { $pull: { favourites: { $in: recipeIds } } }
      )
    }

    await User.findByIdAndDelete(user._id)

    if (firebaseUid) {
      try {
        await firebaseAdmin.deleteUser(firebaseUid)
      } catch (firebaseError) {
        console.error('Firebase account deletion error:', firebaseError)

        return res.status(500).json({
          message: 'RecipeBook data was deleted, but Firebase account deletion failed. Contact support.'
        })
      }
    }

    res.json({
      message: 'Account and associated data deleted successfully'
    })
  } catch (error) {
    console.error('Account deletion error:', error)

    res.status(500).json({
      message: 'Unable to delete account'
    })
  }
})

module.exports = router