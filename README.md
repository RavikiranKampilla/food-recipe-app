# Food Recipe Application

A full-stack web application where users can explore, add, manage, and share their favourite food recipes.

The application is built using the MERN stack (MongoDB, Express.js, React.js, and Node.js). It provides a simple way to discover recipes, save favourites, and manage personal recipes through an easy-to-use interface.

## Project Overview

The Food Recipe Application was developed to make recipe management simple and convenient. Users can create an account, browse available recipes, search for specific dishes, and add their own recipes.

Each registered user can manage their own recipes, save favourites, and rate recipes shared by others.

## Features

- **User Authentication:** Register and log in using an email address and password.
- **Browse Recipes:** View available recipes shared in the application.
- **Add Recipes:** Add new recipes with ingredients, instructions, cooking time, and images.
- **Edit and Delete Recipes:** Manage recipes created by your account.
- **Search Recipes:** Find recipes using their names.
- **Category Filter:** Browse recipes by Breakfast, Lunch, Dinner, and Dessert.
- **Favourites:** Save recipes to a personal favourites list.
- **Recipe Ratings:** Rate recipes and view their average ratings.
- **My Recipes:** View recipes added by your account.
- **Cooking Details:** View cooking time, difficulty level, and number of servings.
- **Sorting:** Sort recipes by newest, shortest cooking time, or longest cooking time.
- **Responsive Design:** Use the application on desktop and mobile devices.

## Technologies Used

### Frontend
- React.js
- Vite
- JavaScript
- HTML
- CSS
- Axios

### Backend
- Node.js
- Express.js
- JavaScript
- REST API

### Database
- MongoDB Atlas
- Mongoose

### Authentication and Security
- JSON Web Token (JWT)
- bcryptjs

### Development Tools
- Visual Studio Code
- Git and GitHub
- Postman
- MongoDB Atlas

## Application Screenshots

The following screenshots show the main pages and features of the application.

### 1. Home Page

The home page displays available recipes, a search bar, category filters, and sorting options.

![Home Page](screenshots/Home1.png)
### Home Page - Recipes
![Home Page](screenshots/Home2.png)

### 2. Login Page

Users can log in to access their accounts and manage their recipes.

![Login](screenshots/Login.png)

### 3. Registration Page

New users can create an account to start using the application.

![Register](screenshots/Register.png)

### 4. Recipe Details

Users can view recipe information, including ingredients, cooking instructions, preparation time, difficulty, and servings.

![Recipe Details](screenshots/recipe-details.png)

### 5. Add Recipe

Logged-in users can add new recipes by entering the recipe name, category, cooking time, ingredients, instructions, and other details.

![Add Recipe](screenshots/add-recipe.png)

### 6. Favourite Recipes

Users can save recipes and access them from their favourites section.

![Favourites](screenshots/favourites.png)

### 7. My Recipes

Users can view and manage the recipes they have created.

![My Recipes](screenshots/my-recipes.png)

### 8. Mobile View

The application layout adjusts to smaller screen sizes for a better mobile experience.

![Mobile View](screenshots/mobile-view.png)

## Project Structure

```text
food-recipe-app/
│
├── backend/
│   ├── middleware/       # Authentication middleware
│   ├── models/           # MongoDB models
│   ├── routes/           # API routes
│   ├── server.js         # Backend entry point
│   └── package.json
│
├── frontend/
│   ├── public/           # Public assets
│   ├── src/              # React components and styles
│   └── package.json
│
├── screenshots/          # Application screenshots
├── .gitignore
└── README.md
```

## Getting Started

Follow these steps to run the application on your local machine.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- MongoDB Atlas account
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/RavikiranKampilla/food-recipe-app.git
```

Move into the project folder:

```bash
cd food-recipe-app
```

### 2. Set Up the Backend

Open a terminal and navigate to the backend folder:

```bash
cd backend
```

Install the required packages:

```bash
npm install
```

Create a `.env` file inside the backend folder and add:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
```

Replace the placeholder values with your own MongoDB connection string and JWT secret.

Start the backend:

```bash
npm run dev
```

The backend will run on:

```text
http://localhost:5000
```

### 3. Set Up the Frontend

Open another terminal and navigate to the frontend folder:

```bash
cd frontend
```

Install the required packages:

```bash
npm install
```

Create a `.env` file inside the frontend folder:

```env
VITE_API_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed in your terminal, usually:

```text
http://localhost:5173
```

## Environment Variables

The application uses environment variables to manage configuration.

| Variable | Description |
|---|---|
| PORT | Backend server port |
| MONGO_URI | MongoDB Atlas connection string |
| JWT_SECRET | Secret used to sign authentication tokens |
| VITE_API_URL | Backend API base URL used by the frontend |

Do not upload your actual `.env` files or secret values to GitHub.

## API Overview

The backend provides REST APIs for authentication and recipe management.

### Authentication Routes

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Log in an existing user |
| DELETE | `/api/auth/delete-account` | Delete the logged-in user's account |

### Recipe Routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/recipes` | Get all recipes |
| GET | `/api/recipes/favorites` | Get favourite recipes |
| POST | `/api/recipes` | Add a new recipe |
| PUT | `/api/recipes/:id` | Update a recipe |
| DELETE | `/api/recipes/:id` | Delete a recipe |
| POST | `/api/recipes/:id/favorite` | Add or remove a favourite |
| POST | `/api/recipes/:id/rating` | Submit or update a rating |

Protected routes require a valid authentication token.

## Database

MongoDB Atlas is used to store application data.

The application uses two main collections:

- **Users:** Stores user information, hashed passwords, and favourite recipes.
- **Recipes:** Stores recipe details, ingredients, instructions, ratings, and ownership information.

## Live Application

**Live Demo:** https://food-recipe-app-1-cbfl.onrender.com

**GitHub Repository:** https://github.com/RavikiranKampilla/food-recipe-app

## Future Improvements

Some features that can be considered for future development:

- Recipe image upload.
- Advanced recipe filtering.
- Improved user profile management.
- Password reset functionality.
- More recipe categories.

## Author

**Ravikiran Kampilla**

GitHub: [RavikiranKampilla](https://github.com/RavikiranKampilla)

---

This project was developed as a practical full-stack application to understand frontend development, backend API integration, database operations, and user authentication using the MERN stack.