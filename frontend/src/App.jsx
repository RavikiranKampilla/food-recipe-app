import { useState, useEffect, useMemo, useRef } from 'react'
import axios from 'axios'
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

  // Refs for automatic scrolling
  const recipeDetailsRef = useRef(null)
  const recipeFormRef = useRef(null)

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

  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem('user')) || null
  )

  const [authMode, setAuthMode] = useState('')
  const [authData, setAuthData] = useState({
    name: '',
    email: '',
    password: ''
  })

  const categories = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Dessert']

  useEffect(() => {
    fetchRecipes()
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

  // Scroll to recipe details when View Recipe is clicked
  useEffect(() => {
    if (selectedRecipe) {
      const timer = setTimeout(() => {
        recipeDetailsRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        })
      }, 100)

      return () => clearTimeout(timer)
    }
  }, [selectedRecipe])

  // Scroll to the form when Add Recipe or Edit is clicked
  useEffect(() => {
    if (showForm) {
      const timer = setTimeout(() => {
        recipeFormRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        })
      }, 100)

      return () => clearTimeout(timer)
    }
  }, [showForm])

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
    const token = localStorage.getItem('token')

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
    const token = localStorage.getItem('token')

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
    const token = localStorage.getItem('token')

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
      const response = await axios.post(
        `${AUTH_URL}/${authMode}`,
        authData
      )

      if (authMode === 'login') {
        localStorage.setItem('token', response.data.token)
        localStorage.setItem('user', JSON.stringify(response.data.user))

        setUser(response.data.user)
        showToast('Login successful.')
      } else {
        showToast('Registration successful. Please login.')
        setAuthMode('login')
      }

      setAuthData({
        name: '',
        email: '',
        password: ''
      })

      if (authMode === 'login') {
        setAuthMode('')
      }
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Something went wrong.',
        'error'
      )
    }
  }

  function handleAuthChange(e) {
    setAuthData({
      ...authData,
      [e.target.name]: e.target.value
    })
  }

  function handleLogout() {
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

    showToast('You have logged out.')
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

    const token = localStorage.getItem('token')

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
    setShowForm(true)
  }

  async function handleDeleteRecipe(id) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this recipe?'
    )

    if (!confirmed) return

    const token = localStorage.getItem('token')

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
  }

  function handleDeleteAccount() {
    setProfileOpen(false)
    setShowDeleteConfirm(true)
  }

  async function confirmDeleteAccount() {
    try {
      const token = localStorage.getItem('token')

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
        <h2>RecipeBook</h2>

        <div className="nav-actions">
          {user ? (
            <>
              <span className="welcome-text">
                Welcome, {user.name}
              </span>

              <button onClick={() => {
                handleCancelForm()
                setShowForm(true)
                setProfileOpen(false)
              }}>
                + Add Recipe
              </button>

              <div className="profile-container">
                <button
                  className="profile-icon"
                  onClick={() => setProfileOpen(!profileOpen)}
                >
                  {user.name.charAt(0).toUpperCase()}
                </button>

                {profileOpen && (
                  <div className="profile-menu">
                    <h3>{user.name}</h3>
                    <p>{user.email}</p>

                    <button onClick={() => {
                      setShowMyRecipes(true)
                      setShowFavourites(false)
                      setProfileOpen(false)
                    }}>
                      My Recipes
                    </button>

                    <button onClick={() => {
                      setShowMyRecipes(false)
                      setShowFavourites(false)
                      setProfileOpen(false)
                    }}>
                      All Recipes
                    </button>

                    <button
                      className="delete-account-button"
                      onClick={handleDeleteAccount}
                    >
                      Delete Account
                    </button>

                    <button onClick={handleLogout}>
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button onClick={() => setAuthMode('login')}>
                Login
              </button>

              <button onClick={() => setAuthMode('register')}>
                Register
              </button>
            </>
          )}
        </div>
      </nav>

      {authMode && (
        <form className="auth-form" onSubmit={handleAuth}>
          <h2>{authMode === 'login' ? 'Login' : 'Register'}</h2>

          {authMode === 'register' && (
            <input
              type="text"
              name="name"
              placeholder="Your name"
              value={authData.name}
              onChange={handleAuthChange}
              required
            />
          )}

          <input
            type="email"
            name="email"
            placeholder="Email"
            value={authData.email}
            onChange={handleAuthChange}
            required
          />

          <input
            type="password"
            name="password"
            placeholder="Password"
            value={authData.password}
            onChange={handleAuthChange}
            required
          />

          <button type="submit">
            {authMode === 'login' ? 'Login' : 'Register'}
          </button>

          <button type="button" onClick={() => setAuthMode('')}>
            Cancel
          </button>
        </form>
      )}

      {showForm && user && (
        <form
          className="recipe-form"
          onSubmit={handleAddRecipe}
          ref={recipeFormRef}
        >
          <h2>{editingRecipeId ? 'Edit Recipe' : 'Add a New Recipe'}</h2>

          <input
            type="text"
            name="name"
            placeholder="Recipe name"
            value={newRecipe.name}
            onChange={handleInputChange}
            required
          />

          <select
            name="category"
            value={newRecipe.category}
            onChange={handleInputChange}
          >
            {categories.slice(1).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <input
            type="text"
            name="time"
            placeholder="Cooking time (e.g. 30 min)"
            value={newRecipe.time}
            onChange={handleInputChange}
            required
          />

          <select
            name="difficulty"
            value={newRecipe.difficulty}
            onChange={handleInputChange}
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <input
            type="number"
            name="servings"
            min="1"
            placeholder="Servings"
            value={newRecipe.servings}
            onChange={handleInputChange}
            required
          />

          <input
            type="text"
            name="image"
            placeholder="Image URL (optional)"
            value={newRecipe.image}
            onChange={handleInputChange}
          />

          <textarea
            name="ingredients"
            placeholder="Ingredients (separate with commas)"
            value={newRecipe.ingredients}
            onChange={handleInputChange}
            required
          />

          <textarea
            name="instructions"
            placeholder="Cooking instructions"
            value={newRecipe.instructions}
            onChange={handleInputChange}
            required
          />

          <button type="submit" disabled={saving}>
            {saving
              ? 'Saving...'
              : editingRecipeId
                ? 'Update Recipe'
                : 'Save Recipe'}
          </button>

          <button type="button" onClick={handleCancelForm}>
            Cancel
          </button>
        </form>
      )}

      <section className="hero">
        <h1>
          Discover Delicious <span>Recipes</span>
        </h1>

        <p className="subtitle">
          Find and share your favourite recipes.
        </p>

        <form
          className="search-form"
          onSubmit={(e) => e.preventDefault()}
        >
          <input
            type="text"
            placeholder="Search recipes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {search && (
            <button
              type="button"
              className="clear-search"
              onClick={() => setSearch('')}
            >
              Clear
            </button>
          )}
        </form>

        <p className="search-count">
          {filteredRecipes.length}{' '}
          {filteredRecipes.length === 1 ? 'recipe' : 'recipes'} found
        </p>
      </section>

      <section className="recipe-section">
        {showMyRecipes && (
          <div className="section-heading">
            <h2>My Recipes</h2>
            <p>Recipes you have added.</p>
          </div>
        )}

        {showFavourites && (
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
                  setShowFavourites(!showFavourites)
                  setShowMyRecipes(false)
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
                  <div className="recipe-card" key={recipe._id}>
                    <div className="recipe-image-container">
                      {recipe.image && (
                        <img
                          src={recipe.image}
                          alt={recipe.name}
                          loading="lazy"
                          decoding="async"
                        />
                      )}

                      <button
                        type="button"
                        className={`favourite-button ${
                          isFavourite(recipe._id) ? 'favourited' : ''
                        }`}
                        onClick={() => handleToggleFavourite(recipe._id)}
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

                      <p className="card-rating">
                        ★ {getAverageRating(recipe)}
                      </p>

                      <button
                        onClick={() => setSelectedRecipe(recipe)}
                      >
                        View Recipe
                      </button>

                      {isOwner(recipe) && (
                        <>
                          <button onClick={() => handleEditRecipe(recipe)}>
                            Edit
                          </button>

                          <button onClick={() => handleDeleteRecipe(recipe._id)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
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

        {selectedRecipe && (
          <div
            className="recipe-details"
            ref={recipeDetailsRef}
          >
            {selectedRecipe.image && (
              <img
                src={selectedRecipe.image}
                alt={selectedRecipe.name}
                className="detail-image"
                loading="lazy"
                decoding="async"
              />
            )}

            <h2>{selectedRecipe.name}</h2>
            <p>Category: {selectedRecipe.category}</p>
            <p>Cooking Time: {selectedRecipe.time}</p>
            <p>Difficulty: {selectedRecipe.difficulty || 'Medium'}</p>
            <p>Servings: {selectedRecipe.servings || 2}</p>

            {renderRating(selectedRecipe)}

            <h3>Ingredients</h3>
            <ul>
              {(selectedRecipe.ingredients || []).map((ingredient, index) => (
                <li key={index}>{ingredient}</li>
              ))}
            </ul>

            <h3>Instructions</h3>
            <p>{selectedRecipe.instructions}</p>

            <button onClick={() => setSelectedRecipe(null)}>
              Close
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

export default App