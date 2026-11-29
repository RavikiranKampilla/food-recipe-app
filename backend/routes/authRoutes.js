const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Recipe = require('../models/Recipe')
const authMiddleware = require('../middleware/authMiddleware')

const router = express.Router()

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Please fill in all fields'
      })
    }

    // Check email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailPattern.test(email.trim())) {
      return res.status(400).json({
        message: 'Please enter a valid email address'
      })
    }

    // Check minimum password length
    if (password.length < 5) {
      return res.status(400).json({
        message: 'Password must be at least 5 characters'
      })
    }

    const existingUser = await User.findOne({
      email: email.trim().toLowerCase()
    })

    if (existingUser) {
      return res.status(400).json({
        message: 'Email already registered'
      })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const user = new User({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword
    })

    await user.save()

    res.status(201).json({
      message: 'Registration successful'
    })
  } catch (error) {
    console.error('Registration error:', error)

    res.status(500).json({
      message: 'Registration failed'
    })
  }
})

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        message: 'Please enter email and password'
      })
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailPattern.test(email.trim())) {
      return res.status(400).json({
        message: 'Please enter a valid email address'
      })
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    })

    if (!user) {
      return res.status(400).json({
        message: 'Invalid email or password'
      })
    }

    const isMatch = await bcrypt.compare(password, user.password)

    if (!isMatch) {
      return res.status(400).json({
        message: 'Invalid email or password'
      })
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    )

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.error('Login error:', error)

    res.status(500).json({
      message: 'Login failed'
    })
  }
})

// Delete account and its recipes
router.delete('/delete-account', authMiddleware, async (req, res) => {
  try {
    const userRecipes = await Recipe.find({
      user: req.user.id
    }).select('_id')

    const recipeIds = userRecipes.map((recipe) => recipe._id)

    await Recipe.deleteMany({ user: req.user.id })

    // Remove deleted recipes from other users' favourites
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