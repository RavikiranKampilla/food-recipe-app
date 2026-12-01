const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },

  email: {
    type: String,
    required: true,
    unique: true
  },

  firebaseUid: {
    type: String,
    unique: true,
    sparse: true
  },

  password: {
    type: String,
    default: null
  },

  favourites: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Recipe'
  }],

  totpEnabled: {
    type: Boolean,
    default: false
  },

  totpSecretEncrypted: {
    type: String,
    default: null
  },

  totpPendingSecretEncrypted: {
    type: String,
    default: null
  },

  totpPendingExpiresAt: {
    type: Date,
    default: null
  },

  recoveryCodeHashes: {
    type: [String],
    default: []
  }

}, { timestamps: true })

module.exports = mongoose.model('User', userSchema)