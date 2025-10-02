const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// CORS configuration
app.use(cors({
  origin: '*', // Allow all origins
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Middleware
app.use(express.json());

// Middleware to handle auth token
app.use((req, res, next) => {
  const token = req.header('Authorization');
  if (token) {
    req.headers.authorization = token;
  }
  next();
});

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// MongoDB connection with retry logic
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    });
    console.log('✅ MongoDB Atlas connected successfully');
  } catch (error) {
    console.error('❌ MongoDB Atlas connection error:', error);
    // Retry connection after 5 seconds
    setTimeout(connectDB, 5000);
  }
};

connectDB();

// Auto-seed products on first run if collection is empty
const Product = require('./models/Product');

const defaultProducts = [
  {
    name: "Avocado Toast with Eggs",
    category: "vegetarian",
    price: 7.49,
    mealType: "breakfast",
    ingredients: ["Avocado", "Eggs", "Bread", "Salt", "Pepper"],
    description: "A hearty and healthy breakfast toast topped with mashed avocado and a poached egg.",
    image: "https://i.postimg.cc/FzHbh6wf/Avocado-Toast-with-Eggs.jpg",
    inStock: true,
    nutritionInfo: {}
  },
  {
    name: "Protein Breakfast Oats",
    category: "vegetarian",
    price: 8.99,
    mealType: "breakfast",
    ingredients: ["Oats", "Milk", "Protein Powder", "Banana", "Berries"],
    description: "High-protein breakfast oats with fresh fruits.",
    image: "https://i.postimg.cc/d0c8h3zc/Protein-Breakfast-Oats.webp",
    inStock: true,
    nutritionInfo: {}
  },
  {
    name: "Chicken Quinoa Salad",
    category: "non-vegetarian",
    price: 12.99,
    mealType: "lunch",
    ingredients: ["Chicken", "Quinoa", "Lettuce", "Tomatoes", "Cucumber", "Olive Oil", "Lemon"],
    description: "A protein-packed salad with grilled chicken and quinoa, perfect for a healthy lunch.",
    image: "https://i.postimg.cc/htdL4TZ0/Chicken-Quinoa-Salad.jpg",
    inStock: true,
    nutritionInfo: {}
  },
  {
    name: "Vegan Lentil Soup",
    category: "vegetarian",
    price: 6.49,
    mealType: "lunch",
    ingredients: ["Lentils", "Carrots", "Celery", "Onions", "Garlic", "Spices"],
    description: "A nourishing, plant-based lentil soup with vegetables and spices.",
    image: "https://i.postimg.cc/QxPgr0mt/Vegan-Lentil-Soup.jpg",
    inStock: true,
    nutritionInfo: {}
  }
];

mongoose.connection.once('open', async () => {
  try {
    const count = await Product.countDocuments();
    if (count === 0) {
      await Product.insertMany(defaultProducts);
      console.log('✅ Seeded default products');
    } else {
      console.log(`ℹ️ Products already present: ${count}`);
    }
  } catch (seedError) {
    console.error('❌ Error during product seeding:', seedError);
  }
});

// Handle MongoDB connection events
mongoose.connection.on('disconnected', () => {
  console.log('MongoDB disconnected! Attempting to reconnect...');
  connectDB();
});

mongoose.connection.on('error', (err) => {
  console.error('MongoDB connection error:', err);
});

// Routes
app.use('/user', require('./routes/user'));
app.use('/mealplan', require('./routes/mealplan'));
app.use('/products', require('./routes/products'));
app.use('/cart', require('./routes/cart'));
const nutritionTrackerRoutes = require('./routes/nutritionTracker');
const exerciseRoutes = require('./routes/exercise');

app.use('/api/nutrition', nutritionTrackerRoutes);
app.use('/api/exercise', exerciseRoutes);

// Basic route for testing
app.get('/', (req, res) => {
  res.json({ message: 'Welcome to Olym+ API' });
});

const PORT = process.env.PORT || 5000;

// Handle server errors
const startServer = () => {
  try {
    const server = app.listen(PORT, () => {
      console.log(`✅ Server running on port ${PORT}`);
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.log(`❌ Port ${PORT} is busy, retrying in 10 seconds...`);
        setTimeout(() => {
          server.close();
          startServer();
        }, 10000);
      } else {
        console.error('Server error:', error);
      }
    });
  } catch (error) {
    console.error('Failed to start server:', error);
  }
};

startServer(); 