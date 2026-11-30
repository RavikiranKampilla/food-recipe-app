
const express = require('express')
const User = require('../models/User')
const Recipe = require('../models/Recipe')
const authMiddleware = require('../middleware/authMiddleware')

const router = express.Router()

// Sync Firebase user with MongoDB
router.post('/sync', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)

    res.json({
      message: 'User synced successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.error('User sync error:', error)

    res.status(500).json({
      message: 'Unable to sync user'
    })
  }
})

// Delete account and its recipes
router.delete('/delete-account', authMiddleware, async (req, res) => {
  try {
    const userRecipes = await Recipe.find({
      user: req.user.id
    }).select('_id')

    const recipeIds = userRecipes.map(recipe => recipe._id)

    await Recipe.deleteMany({
      user: req.user.id
    })

    await User.updateMany(
      { favourites: { $in: recipeIds } },
      { $pull: { favourites: { $in: recipeIds } } }
    )

    await User.findByIdAndDelete(req.user.id)

    res.json({
      message: 'Account and your recipes deleted successfully'
    })
  } catch (error) {
    console.error('Account deletion error:', error)

    res.status(500).json({
      message: 'Unable to delete account'
    })
  }
})

module.exports = router
