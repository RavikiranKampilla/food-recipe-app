import { useState, useEffect, useMemo } from 'react'
import axios from 'axios'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail
} from 'firebase/auth'
import { auth, googleProvider } from './firebase'
import './App.css'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'
const API_URL = `${BASE_URL}/api/recipes`
const AUTH_URL = `${BASE_URL}/api/auth`

const emptyRecipe = {
  name: '',
  category: 'Breakfast',
  time: '',
  image: '',
  ingredients: '',
  instructions: '',
  difficulty: 'Medium',
  servings: 2
}

function getCookingMinutes(time) {
  const match = String(time || '').match(/\d+/)
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER
}

function getRecipeDate(recipe) {
  if (recipe.createdAt) {
    return new Date(recipe.createdAt).getTime()
  }

  return parseInt(recipe._id.substring(0, 8), 16) * 1000
}

function App() {
  const [recipes, setRecipes] = useState([])
  const [favourites, setFavourites] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const [showFavourites, setShowFavourites] = useState(false)
  const [showMyRecipes, setShowMyRecipes] = useState(false)

  const [selectedRecipe, setSelectedRecipe] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingRecipeId, setEditingRecipeId] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [visibleCount, setVisibleCount] = useState(12)

  const [newRecipe, setNewRecipe] = useState(emptyRecipe)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [ratingLoading, setRatingLoading] = useState(false)

  const [toast, setToast] = useState(null)

  const [user, setUser] = useState(null)

  const [authMode, setAuthMode] = useState('login')
  const [page, setPage] = useState('home')
  const [returnPage, setReturnPage] = useState('home')
  const [authData, setAuthData] = useState({
    name: '',
    email: '',
    password: ''
  })

  const categories = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Dessert']

  useEffect(() => {
    fetchRecipes()
  }, [])

  // Keep the app in sync with Firebase login status.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        setUser(null)
        return
      }

      try {
        const token = await firebaseUser.getIdToken()

        const response = await axios.post(
          `${AUTH_URL}/sync`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )

        localStorage.setItem('token', token)
        localStorage.setItem('user', JSON.stringify(response.data.user))
        setUser(response.data.user)
      } catch (error) {
        console.error('Unable to sync Firebase user:', error)
        showToast('Unable to load your account. Please sign in again.', 'error')
        await signOut(auth)
      }
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    if (user) {
      fetchFavourites()
    } else {
      setFavourites([])
    }
  }, [user])

  useEffect(() => {
    setVisibleCount(12)
  }, [search, category, sortBy, showFavourites, showMyRecipes])

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(() => {
      setToast(null)
    }, 3000)

    return () => clearTimeout(timer)
  }, [toast])

  // Close profile dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (!e.target.closest('.profile-container')) {
        setProfileOpen(false)
      }
    }

    document.addEventListener('click', handleClickOutside)

    return () => {
      document.removeEventListener('click', handleClickOutside)
    }
  }, [])

  function showToast(message, type = 'success') {
    setToast({ message, type })
  }

  // Get a fresh Firebase token whenever a protected API is called.
  async function getFirebaseToken() {
    if (!auth.currentUser) return null
    return await auth.currentUser.getIdToken()
  }

  async function fetchRecipes() {
    setLoading(true)

    try {
      const response = await axios.get(API_URL)
      setRecipes(response.data)
    } catch (error) {
      console.error('Error fetching recipes:', error)
      showToast('Unable to load recipes. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function fetchFavourites() {
    const token = await getFirebaseToken()

    if (!token) {
      setFavourites([])
      return
    }

    try {
      const response = await axios.get(`${API_URL}/favorites`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setFavourites(response.data.map((recipe) => recipe._id))
    } catch (error) {
      console.error('Error fetching favourites:', error)
      showToast('Unable to load favourites.', 'error')
    }
  }

  function isFavourite(recipeId) {
    return favourites.includes(recipeId)
  }

  function getAverageRating(recipe) {
    const ratings = recipe.ratings || []

    if (ratings.length === 0) return 'No ratings yet'

    const total = ratings.reduce((sum, item) => sum + item.value, 0)
    return (total / ratings.length).toFixed(1)
  }

  function getUserRating(recipe) {
    if (!user) return 0

    const rating = (recipe.ratings || []).find(
      (item) => String(item.user) === String(user.id) ||
        String(item.user?._id) === String(user.id)
    )

    return rating ? rating.value : 0
  }

  async function handleToggleFavourite(recipeId) {
    const token = await getFirebaseToken()

    if (!user || !token) {
      showToast('Please login to save favourite recipes.', 'error')
      return
    }

    try {
      const response = await axios.post(
        `${API_URL}/${recipeId}/favorite`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      if (response.data.isFavourite) {
        setFavourites((previous) => [...previous, recipeId])
      } else {
        setFavourites((previous) =>
          previous.filter((id) => id !== recipeId)
        )
      }

      showToast(response.data.message)
    } catch (error) {
      console.error('Favourite error:', error)
      showToast(
        error.response?.data?.message || 'Unable to update favourite.',
        'error'
      )
    }
  }

  async function handleRating(recipeId, rating) {
    const token = await getFirebaseToken()

    if (!user || !token) {
      showToast('Please login to rate recipes.', 'error')
      return
    }

    setRatingLoading(true)

    try {
      const response = await axios.post(
        `${API_URL}/${recipeId}/rating`,
        { rating },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      setRecipes((previous) =>
        previous.map((recipe) =>
          recipe._id === recipeId
            ? { ...recipe, ratings: response.data.ratings }
            : recipe
        )
      )

      if (selectedRecipe?._id === recipeId) {
        setSelectedRecipe((previous) => ({
          ...previous,
          ratings: response.data.ratings
        }))
      }

      showToast('Your rating has been saved.')
    } catch (error) {
      console.error('Rating error:', error)
      showToast(
        error.response?.data?.message || 'Unable to save rating.',
        'error'
      )
    } finally {
      setRatingLoading(false)
    }
  }

  async function handleAuth(e) {
    e.preventDefault()

    try {
      if (authMode === 'register') {
        const result = await createUserWithEmailAndPassword(
          auth,
          authData.email.trim(),
          authData.password
        )

        await updateProfile(result.user, {
          displayName: authData.name.trim()
        })

        showToast('Account created successfully.')
      } else {
        await signInWithEmailAndPassword(
          auth,
          authData.email.trim(),
          authData.password
        )

        showToast('Login successful.')
      }

      setPage('home')
      setAuthData({
        name: '',
        email: '',
        password: ''
      })
    } catch (error) {
      console.error('Authentication error:', error)

      const messages = {
        'auth/email-already-in-use': 'This email is already registered.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/weak-password': 'Password must contain at least 6 characters.',
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/user-disabled': 'This account has been disabled.',
        'auth/too-many-requests': 'Too many attempts. Please try again later.'
      }

      showToast(messages[error.code] || 'Unable to sign in. Please try again.', 'error')
    }
  }

  async function handleGoogleLogin() {
    try {
      await signInWithPopup(auth, googleProvider)
      setPage('home')
      showToast('Google login successful.')
    } catch (error) {
      console.error('Google login error:', error)

      if (error.code === 'auth/popup-closed-by-user') {
        showToast('Google sign-in was cancelled.', 'error')
      } else {
        showToast('Google sign-in failed. Please try again.', 'error')
      }
    }
  }

  // Send a password reset email for the currently signed-in user.
  async function handleChangePassword() {
    if (!user?.email) {
      showToast('Unable to find your email address.', 'error')
      return
    }

    try {
      await sendPasswordResetEmail(auth, user.email)
      setProfileOpen(false)
      showToast('Password reset link sent to your email.')
    } catch (error) {
      console.error('Password reset error:', error)
      showToast('Unable to send reset email. Please try again.', 'error')
    }
  }

  // Send a password reset email from the login page.
  async function handleForgotPassword() {
    const email = authData.email.trim()

    if (!email) {
      showToast('Please enter your email address first.', 'error')
      return
    }

    try {
      await sendPasswordResetEmail(auth, email)
      showToast('Password reset link sent. Please check your email.')
    } catch (error) {
      console.error('Forgot password error:', error)
      showToast('Unable to send reset email. Check the email and try again.', 'error')
    }
  }

  function handleAuthChange(e) {
    setAuthData({
      ...authData,
      [e.target.name]: e.target.value
    })
  }

  async function handleLogout() {
    try {
      await signOut(auth)

      localStorage.removeItem('token')
      localStorage.removeItem('user')

      setUser(null)
      setFavourites([])
      setShowForm(false)
      setSelectedRecipe(null)
      setEditingRecipeId(null)
      setProfileOpen(false)
      setShowFavourites(false)
      setShowMyRecipes(false)
      setReturnPage('home')
      setPage('home')

      showToast('You have logged out.')
    } catch (error) {
      console.error('Logout error:', error)
      showToast('Unable to log out. Please try again.', 'error')
    }
  }

  function isOwner(recipe) {
    if (!user || !recipe.user) return false

    const recipeUser =
      typeof recipe.user === 'object'
        ? recipe.user._id
        : recipe.user

    return String(recipeUser) === String(user.id)
  }

  const filteredRecipes = useMemo(() => {
    const searchText = search.toLowerCase().trim()

    let result = recipes.filter((recipe) => {
      const matchesSearch =
        (recipe.name || '').toLowerCase().includes(searchText)

      const matchesCategory =
        category === 'All' || recipe.category === category

      const matchesFavourite =
        !showFavourites || favourites.includes(recipe._id)

      const matchesMyRecipes =
        !showMyRecipes || isOwner(recipe)

      return (
        matchesSearch &&
        matchesCategory &&
        matchesFavourite &&
        matchesMyRecipes
      )
    })

    result = [...result]

    if (sortBy === 'newest') {
      result.sort((a, b) => getRecipeDate(b) - getRecipeDate(a))
    } else if (sortBy === 'shortest') {
      result.sort(
        (a, b) => getCookingMinutes(a.time) - getCookingMinutes(b.time)
      )
    } else if (sortBy === 'longest') {
      result.sort(
        (a, b) => getCookingMinutes(b.time) - getCookingMinutes(a.time)
      )
    }

    return result
  }, [
    recipes,
    search,
    category,
    sortBy,
    showFavourites,
    showMyRecipes,
    favourites,
    user
  ])

  function handleInputChange(e) {
    const { name, value } = e.target

    setNewRecipe({
      ...newRecipe,
      [name]: value
    })
  }

  async function handleAddRecipe(e) {
    e.preventDefault()

    const ingredients = newRecipe.ingredients
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '')

    if (ingredients.length === 0) {
      showToast('Please enter at least one ingredient.', 'error')
      return
    }

    if (!newRecipe.instructions.trim()) {
      showToast('Please enter cooking instructions.', 'error')
      return
    }

    if (Number(newRecipe.servings) < 1) {
      showToast('Servings must be at least 1.', 'error')
      return
    }

    const recipe = {
      ...newRecipe,
      name: newRecipe.name.trim(),
      time: newRecipe.time.trim(),
      instructions: newRecipe.instructions.trim(),
      servings: Number(newRecipe.servings),
      ingredients
    }

    const token = await getFirebaseToken()

    setSaving(true)

    try {
      const config = {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }

      if (editingRecipeId) {
        await axios.put(
          `${API_URL}/${editingRecipeId}`,
          recipe,
          config
        )

        showToast('Recipe updated successfully.')
      } else {
        await axios.post(API_URL, recipe, config)
        showToast('Recipe added successfully.')
      }

      setNewRecipe(emptyRecipe)
      setEditingRecipeId(null)
      setShowForm(false)
      setPage(returnPage)

      await fetchRecipes()
    } catch (error) {
      console.error('Error saving recipe:', error)
      showToast(
        error.response?.data?.message || 'Unable to save recipe.',
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  function handleEditRecipe(recipe) {
    if (!isOwner(recipe)) return

    setNewRecipe({
      name: recipe.name || '',
      category: recipe.category || 'Breakfast',
      time: recipe.time || '',
      image: recipe.image || '',
      ingredients: (recipe.ingredients || []).join(', '),
      instructions: recipe.instructions || '',
      difficulty: recipe.difficulty || 'Medium',
      servings: recipe.servings || 2
    })

    setEditingRecipeId(recipe._id)
    setSelectedRecipe(null)
    setReturnPage(page === 'recipe' ? returnPage : page)
    setShowForm(true)
    setPage('add')
  }

  async function handleDeleteRecipe(id) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this recipe?'
    )

    if (!confirmed) return

    const token = await getFirebaseToken()

    try {
      await axios.delete(`${API_URL}/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setRecipes((previous) =>
        previous.filter((recipe) => recipe._id !== id)
      )

      setFavourites((previous) =>
        previous.filter((recipeId) => recipeId !== id)
      )

      if (selectedRecipe?._id === id) {
        setSelectedRecipe(null)
        setPage(returnPage)
      }

      showToast('Recipe deleted successfully.')
    } catch (error) {
      console.error('Delete error:', error)
      showToast(
        error.response?.data?.message || 'Unable to delete recipe.',
        'error'
      )
    }
  }

  function handleCancelForm() {
    setShowForm(false)
    setEditingRecipeId(null)
    setNewRecipe(emptyRecipe)
    setPage(returnPage)
  }

  function handleDeleteAccount() {
    setProfileOpen(false)
    setShowDeleteConfirm(true)
  }

  async function confirmDeleteAccount() {
    try {
      const token = await getFirebaseToken()

      await axios.delete(`${AUTH_URL}/delete-account`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setShowDeleteConfirm(false)
      handleLogout()
      await fetchRecipes()
      showToast('Account deleted successfully.')
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Unable to delete account.',
        'error'
      )
    }
  }

  function renderRating(recipe) {
    const currentRating = getUserRating(recipe)

    return (
      <div className="rating-area">
        <p className="average-rating">
          ★ {getAverageRating(recipe)}
          {recipe.ratings?.length > 0 &&
            ` (${recipe.ratings.length} ratings)`}
        </p>

        {user ? (
          <div className="rating-input">
            <span>Your rating:</span>

            <div className="rating-stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  disabled={ratingLoading}
                  className={star <= currentRating ? 'selected' : ''}
                  onClick={() => handleRating(recipe._id, star)}
                  aria-label={`Rate ${star} out of 5`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="rating-hint">Login to rate this recipe.</p>
        )}
      </div>
    )
  }

  return (
    <div className="app">
      {toast && (
        <div className={`toast-message ${toast.type}`}>
          {toast.message}
        </div>
      )}

      {showDeleteConfirm && (
        <div className="confirm-overlay">
          <div
            className="confirm-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
          >
            <h2 id="delete-confirm-title">Delete Account?</h2>
            <p>
              Are you sure you want to permanently delete your account and
              all your recipes? This action cannot be undone.
            </p>

            <div className="confirm-buttons">
              <button
                type="button"
                className="cancel-button"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-delete-button"
                onClick={confirmDeleteAccount}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="navbar">
        <button className="brand" type="button" onClick={() => {
          setPage('home')
          setReturnPage('home')
          setSelectedRecipe(null)
          setShowForm(false)
          setShowFavourites(false)
          setShowMyRecipes(false)
          setAuthMode('login')
        }}>
          <span className="brand-mark">R</span>
          <span>RecipeBook</span>
        </button>

        <div className="nav-actions">
          <button className="nav-link" onClick={() => {
            setPage('home')
            setShowFavourites(false)
            setShowMyRecipes(false)
            setSelectedRecipe(null)
          }}>Explore</button>

          {user ? (
            <>
              <button className="primary-button nav-add" onClick={() => {
                setReturnPage(['home', 'my-recipes', 'favourites'].includes(page) ? page : 'home')
                setNewRecipe(emptyRecipe)
                setEditingRecipeId(null)
                setShowForm(true)
                setPage('add')
              }}>+ Add recipe</button>

              <div className="profile-container">
                <button className="profile-icon" onClick={() => setProfileOpen(!profileOpen)}>
                  {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                </button>
                {profileOpen && (
                  <div className="profile-menu">
                    <h3>{user.name}</h3>
                    <p>{user.email}</p>
                    <button onClick={() => {
                      setShowMyRecipes(true)
                      setShowFavourites(false)
                      setPage('my-recipes')
                      setProfileOpen(false)
                    }}>My recipes</button>
                    <button onClick={() => {
                      setShowFavourites(true)
                      setShowMyRecipes(false)
                      setPage('favourites')
                      setProfileOpen(false)
                    }}>Favourites</button>
                    <button onClick={() => {
                      setShowMyRecipes(false)
                      setShowFavourites(false)
                      setPage('home')
                      setProfileOpen(false)
                    }}>All recipes</button>
                    <button onClick={handleChangePassword}>Change password</button>
                    <button className="delete-account-button" onClick={handleDeleteAccount}>Delete account</button>
                    <button onClick={handleLogout}>Log out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button className="nav-link" onClick={() => {
                setAuthMode('login')
                setPage('auth')
              }}>Log in</button>
              <button className="primary-button" onClick={() => {
                setAuthMode('register')
                setPage('auth')
              }}>Create account</button>
            </>
          )}
        </div>
      </nav>

      {page === 'auth' && (
        <main className="auth-page">
          <section className="auth-visual auth-visual-modern">
            <div className="auth-visual-content auth-simple-content">
              <span className="auth-brand-mark">R</span>
              <span className="auth-side-label">RECIPEBOOK</span>
              <h1>Recipes, <em>made simple.</em></h1>
              <p>Discover new dishes, keep the recipes you love, and share your own creations.</p>
              <div className="auth-side-tags">
                <span>DISCOVER</span><i /> <span>SAVE</span><i /> <span>SHARE</span>
              </div>
            </div>
            <div className="auth-decor-circle auth-decor-one" aria-hidden="true" />
            <div className="auth-decor-circle auth-decor-two" aria-hidden="true" />
          </section>
          <section className="auth-panel">
            <form className="auth-form" onSubmit={handleAuth}>
              <span className="eyebrow">{authMode === 'login' ? 'WELCOME BACK' : 'JOIN THE COMMUNITY'}</span>
              <h2>{authMode === 'login' ? 'Log in to RecipeBook' : 'Create your account'}</h2>
              <p className="form-intro">{authMode === 'login' ? 'Your next favourite recipe is waiting.' : 'Save recipes and share your cooking ideas.'}</p>

              {authMode === 'register' && (
                <label>
                  Your name
                  <input type="text" name="name" placeholder="Enter your name" value={authData.name} onChange={handleAuthChange} required />
                </label>
              )}
              <label>
                Email address
                <input type="email" name="email" placeholder="you@example.com" value={authData.email} onChange={handleAuthChange} required />
              </label>
              <label>
                Password
                <input type="password" name="password" placeholder="At least 6 characters" value={authData.password} onChange={handleAuthChange} minLength="6" required />
              </label>
              {authMode === 'login' && (
                <div className="forgot-password">
                  <button type="button" onClick={handleForgotPassword}>
                    Forgot password?
                  </button>
                </div>
              )}
              <button className="primary-button full-button" type="submit">
                {authMode === 'login' ? 'Log in' : 'Create account'}
              </button>
              <div className="auth-divider"><span>or continue with</span></div>
              <button className="google-button full-button" type="button" onClick={handleGoogleLogin}>
                <span className="google-g">G</span> Continue with Google
              </button>
              <p className="auth-switch">
                {authMode === 'login' ? "Don't have an account?" : 'Already have an account?'}
                <button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>
                  {authMode === 'login' ? 'Sign up' : 'Log in'}
                </button>
              </p>
              <button className="back-link" type="button" onClick={() => setPage('home')}>← Back to exploring recipes</button>
            </form>
          </section>
        </main>
      )}

      {page === 'add' && user && showForm && (
        <main className="editor-page">
          <div className="page-heading">
            <button className="back-link" onClick={handleCancelForm}>← Back to recipes</button>
            <span className="eyebrow">YOUR KITCHEN, YOUR CREATION</span>
            <h1>{editingRecipeId ? 'Edit your recipe' : 'Share a recipe'}</h1>
            <p>Add the details so everyone can recreate your dish.</p>
          </div>
          <form className="recipe-form" onSubmit={handleAddRecipe}>
            <div className="form-section-title"><span>01</span><div><h2>Recipe basics</h2><p>Give your recipe a name and a few details.</p></div></div>
            <label>Recipe name<input type="text" name="name" placeholder="e.g. Creamy tomato pasta" value={newRecipe.name} onChange={handleInputChange} required /></label>
            <div className="form-row">
              <label>Category<select name="category" value={newRecipe.category} onChange={handleInputChange}>{categories.slice(1).map(item => <option key={item} value={item}>{item}</option>)}</select></label>
              <label>Cooking time<input type="text" name="time" placeholder="e.g. 30 min" value={newRecipe.time} onChange={handleInputChange} required /></label>
            </div>
            <div className="form-row">
              <label>Difficulty<select name="difficulty" value={newRecipe.difficulty} onChange={handleInputChange}><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
              <label>Servings<input type="number" name="servings" min="1" value={newRecipe.servings} onChange={handleInputChange} required /></label>
            </div>
            <label>Recipe image URL <span className="optional-label">Optional</span><input type="url" name="image" placeholder="https://example.com/your-food-image.jpg" value={newRecipe.image} onChange={handleInputChange} /></label>
            {newRecipe.image && <div className="image-preview"><img src={newRecipe.image} alt="Recipe preview" onError={e => { e.currentTarget.style.display = 'none' }} /><span>Image preview</span></div>}

            <div className="form-section-title"><span>02</span><div><h2>Ingredients & method</h2><p>List what you need and how to prepare it.</p></div></div>
            <label>Ingredients <span className="optional-label">Separate each with a comma</span><textarea name="ingredients" placeholder="Tomatoes, olive oil, garlic, pasta..." value={newRecipe.ingredients} onChange={handleInputChange} rows="4" required /></label>
            <label>Cooking instructions<textarea name="instructions" placeholder="1. Prepare the ingredients...&#10;2. Heat the pan..." value={newRecipe.instructions} onChange={handleInputChange} rows="7" required /></label>
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={handleCancelForm}>Cancel</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : editingRecipeId ? 'Save changes' : 'Publish recipe'}</button>
            </div>
          </form>
        </main>
      )}

      {['home', 'my-recipes', 'favourites'].includes(page) && (
        <>
          {page === 'home' && <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">FIND YOUR NEXT FAVOURITE</span>
              <h1>Every recipe has<br /><em>a story to share.</em></h1>
              <p className="subtitle">Explore simple, delicious ideas. Save the ones you love and share your own creations.</p>
              <form className="search-form" onSubmit={e => e.preventDefault()}>
                <span className="search-icon">⌕</span>
                <input type="search" placeholder="Search dishes, ingredients..." value={search} onChange={e => setSearch(e.target.value)} />
                {search && <button type="button" className="clear-search" onClick={() => setSearch('')}>Clear</button>}
              </form>
              <p className="search-count">{filteredRecipes.length} recipes to explore</p>
            </div>
            <div className="hero-visual">
              <img src="https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1000&q=85" alt="Fresh colourful meal" />
              <div className="hero-note"><strong>Cook something lovely</strong><span>Discover · Save · Share</span></div>
            </div>
          </section>}
      <section className="recipe-section">
        {page === 'my-recipes' && (
          <div className="section-heading">
            <h2>My Recipes</h2>
            <p>Recipes you have added.</p>
          </div>
        )}

        {page === 'favourites' && (
          <div className="section-heading">
            <h2>My Favourite Recipes</h2>
            <p>Your saved recipes.</p>
          </div>
        )}

        <div className="recipe-controls">
          <div className="categories">
            {categories.map((item) => (
              <button
                key={item}
                className={category === item ? 'active' : ''}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="filter-actions">
            {user && (
              <button
                className={showFavourites ? 'active' : ''}
                onClick={() => {
                  const openFavourites = page !== 'favourites'
                  setShowFavourites(openFavourites)
                  setShowMyRecipes(false)
                  setPage(openFavourites ? 'favourites' : 'home')
                }}
              >
                ♥ Favourites
              </button>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort recipes"
            >
              <option value="newest">Newest First</option>
              <option value="shortest">Shortest Cooking Time</option>
              <option value="longest">Longest Cooking Time</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading-message">
            <div className="loader"></div>
            <p>Loading recipes...</p>
          </div>
        ) : (
          <>
            <div className="recipe-grid">
              {filteredRecipes.length > 0 ? (
                filteredRecipes.slice(0, visibleCount).map((recipe) => (
                  <article className="recipe-card" key={recipe._id}>
                    <div className="recipe-card-main" role="button" tabIndex={0}
                      onClick={() => {
                        setReturnPage(page)
                        setSelectedRecipe(recipe)
                        setPage('recipe')
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setReturnPage(page)
                          setSelectedRecipe(recipe)
                          setPage('recipe')
                        }
                      }}>

                    <div className="recipe-image-container">
                      {recipe.image
                        ? <img src={recipe.image} alt={recipe.name} loading="lazy" decoding="async" />
                        : <div className="card-image-placeholder">🍽️</div>}

                      <button
                        type="button"
                        className={`favourite-button ${
                          isFavourite(recipe._id) ? 'favourited' : ''
                        }`}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleFavourite(recipe._id)
                        }}
                        aria-label="Toggle favourite"
                      >
                        {isFavourite(recipe._id) ? '♥' : '♡'}
                      </button>
                    </div>

                    <div className="recipe-info">
                      <span>{recipe.category}</span>
                      <h3>{recipe.name}</h3>

                      <p>⏱ {recipe.time}</p>
                      <p>Difficulty: {recipe.difficulty || 'Medium'}</p>
                      <p>Serves: {recipe.servings || 2}</p>

                      <p className="card-rating">★ {getAverageRating(recipe)}</p>
                      <span className="view-recipe-link">View recipe →</span>

                    </div>
                    </div>
                    {isOwner(recipe) && (
                      <div className="card-owner-actions">
                        <button onClick={() => handleEditRecipe(recipe)}>Edit</button>
                        <button onClick={() => handleDeleteRecipe(recipe._id)}>Delete</button>
                      </div>
                    )}
                  </article>
                ))
              ) : (
                <p className="no-recipes">
                  {showFavourites
                    ? 'You have no favourite recipes yet.'
                    : showMyRecipes
                      ? 'You have not added any recipes yet.'
                      : 'No recipes found. Try another search or category.'}
                </p>
              )}
            </div>

            {filteredRecipes.length > visibleCount && (
              <div className="show-more-container">
                <button
                  className="show-more-button"
                  onClick={() => setVisibleCount((count) => count + 12)}
                >
                  Load More Recipes
                </button>
              </div>
            )}
          </>
        )}

      </section>
        </>
      )}

      {page === 'recipe' && selectedRecipe && (
        <main className="detail-page">
          <button className="back-link" onClick={() => {
            setPage(returnPage)
            setSelectedRecipe(null)
          }}>← Back to recipes</button>
          <div className="detail-layout">
            <div className="detail-photo">
              {selectedRecipe.image
                ? <img src={selectedRecipe.image} alt={selectedRecipe.name} />
                : <div className="detail-placeholder">🍽️</div>}
            </div>
            <article className="detail-content">
              <span className="eyebrow">{selectedRecipe.category || 'RECIPE'}</span>
              <h1>{selectedRecipe.name}</h1>
              <p className="detail-description">A delicious recipe to prepare and enjoy.</p>
              <div className="detail-stats">
                <div><span>COOKING TIME</span><strong>{selectedRecipe.time || '—'}</strong></div>
                <div><span>DIFFICULTY</span><strong>{selectedRecipe.difficulty || 'Medium'}</strong></div>
                <div><span>SERVINGS</span><strong>{selectedRecipe.servings || 2}</strong></div>
              </div>
              {renderRating(selectedRecipe)}
              {isOwner(selectedRecipe) && (
                <div className="detail-owner-actions">
                  <button className="secondary-button" onClick={() => handleEditRecipe(selectedRecipe)}>Edit recipe</button>
                  <button className="danger-button" onClick={() => handleDeleteRecipe(selectedRecipe._id)}>Delete recipe</button>
                </div>
              )}
            </article>
          </div>
          <div className="detail-sections">
            <section><h2>Ingredients</h2><ul className="ingredient-list">{(selectedRecipe.ingredients || []).map((ingredient, index) => <li key={index}><span>✓</span>{ingredient}</li>)}</ul></section>
            <section><h2>How to make it</h2><p className="instructions-text">{selectedRecipe.instructions}</p></section>
          </div>
        </main>
      )}

    </div>
  )
}

export default App