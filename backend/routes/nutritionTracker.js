const express = require('express');
const router = express.Router();
const NutritionTracker = require('../models/NutritionTracker');
const auth = require('../middleware/auth');
const axios = require('axios');
const mongoose = require('mongoose');

router.use(auth);

// Get today's tracking data
router.get('/', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let tracker = await NutritionTracker.findOne({
      userId: req.user.id,
      date: {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    if (!tracker) {
      tracker = new NutritionTracker({
        userId: req.user.id,
        mealHistory: [],
        waterIntake: 0,
        dailyGoals: {
          calories: 2000,
          protein: 150,
          carbs: 250,
          fat: 70,
          fiber: 30,
          water: 10
        }
      });
      await tracker.save();
    }

    // Ensure water goal reflects new default if older docs still at 8
    if (!tracker.dailyGoals || typeof tracker.dailyGoals.water !== 'number' || tracker.dailyGoals.water < 10) {
      tracker.dailyGoals = {
        calories: tracker.dailyGoals?.calories ?? 2000,
        protein: tracker.dailyGoals?.protein ?? 150,
        carbs: tracker.dailyGoals?.carbs ?? 250,
        fat: tracker.dailyGoals?.fat ?? 70,
        fiber: tracker.dailyGoals?.fiber ?? 30,
        water: 10
      };
      await tracker.save();
    }

    // Format response to match frontend expectations
    res.json({
      dailyGoals: tracker.dailyGoals,
      mealHistory: tracker.mealHistory,
      waterIntake: tracker.waterIntake
    });
  } catch (error) {
    console.error('Error fetching nutrition data:', error);
    res.status(500).json({ message: 'Error fetching nutrition data' });
  }
});

// Helper: call CalorieNinjas to parse a food query string into nutrition
async function fetchNutritionFromCalorieNinjas(query) {
  if (!process.env.CALORIE_NINJAS_API_KEY) {
    throw new Error('CALORIE_NINJAS_API_KEY is not set');
  }
  const url = `https://api.calorieninjas.com/v1/nutrition?query=${encodeURIComponent(query)}`;
  const response = await axios.get(url, {
    headers: { 'X-Api-Key': process.env.CALORIE_NINJAS_API_KEY }
  });
  return response.data;
}

// Add meal entry
router.post('/meal', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let tracker = await NutritionTracker.findOne({
      userId: req.user.id,
      date: {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    if (!tracker) {
      tracker = new NutritionTracker({
        userId: req.user.id,
        mealHistory: [],
        waterIntake: 0
      });
    }

    const {
      query, // e.g., "2 boiled eggs" or "200g chicken breast"
      mealType, // required enum
      foodName,
      calories,
      protein,
      carbs,
      fat,
      fiber
    } = req.body;

    // If client sends a query, try auto-resolving via CalorieNinjas
    if (query) {
      try {
        const data = await fetchNutritionFromCalorieNinjas(query);
        const item = Array.isArray(data?.items) && data.items.length > 0 ? data.items[0] : null;
        if (!item) {
          return res.status(404).json({ manualRequired: true, message: 'No nutrition data found for this input.' });
        }

        // Map CalorieNinjas fields to our schema
        const entry = {
          foodName: item.name || query,
          calories: Math.round(Number(item.calories || 0)),
          protein: Number(item.protein_g || 0),
          carbs: Number(item.carbohydrates_total_g || 0),
          fat: Number(item.fat_total_g || 0),
          fiber: Number(item.fiber_g || 0),
          mealType: mealType || 'breakfast'
        };

        tracker.mealHistory.push(entry);
        await tracker.save();
        return res.json({
          dailyGoals: tracker.dailyGoals,
          mealHistory: tracker.mealHistory,
          waterIntake: tracker.waterIntake
        });
      } catch (apiErr) {
        console.error('CalorieNinjas API error:', apiErr?.response?.data || apiErr.message);
        return res.status(502).json({ manualRequired: true, message: 'Nutrition service unavailable. Please enter values manually.' });
      }
    }

    // Fallback: accept manual macro entry (backward compatible)
    if (!foodName || calories == null || protein == null || carbs == null || fat == null || fiber == null || !mealType) {
      return res.status(400).json({ message: 'Missing required fields. Provide either query or full nutrition fields.' });
    }

    tracker.mealHistory.push({ foodName, calories, protein, carbs, fat, fiber, mealType });
    await tracker.save();

    res.json({
      dailyGoals: tracker.dailyGoals,
      mealHistory: tracker.mealHistory,
      waterIntake: tracker.waterIntake
    });
  } catch (error) {
    console.error('Error adding meal:', error);
    res.status(500).json({ message: 'Error adding meal' });
  }
});

// Update water intake
router.post('/water', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let tracker = await NutritionTracker.findOne({
      userId: req.user.id,
      date: {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    let { delta = 1 } = req.body || {};
    delta = Number.isFinite(Number(delta)) ? Number(delta) : 0;
    if (!tracker) {
      tracker = new NutritionTracker({
        userId: req.user.id,
        mealHistory: [],
        waterIntake: Math.max(0, delta > 0 ? delta : 0)
      });
    } else {
      // Ensure goals object exists
      if (!tracker.dailyGoals) {
        tracker.dailyGoals = { calories: 2000, protein: 150, carbs: 250, fat: 70, fiber: 30, water: 10 };
      }
      const current = Number(tracker.waterIntake || 0);
      const goal = Number(tracker.dailyGoals.water || 10);
      const next = Math.max(0, current + delta);
      tracker.waterIntake = Math.min(goal, next);
    }

    await tracker.save();
    res.json(tracker);
  } catch (error) {
    console.error('Error updating water intake:', error);
    res.status(500).json({ message: 'Error updating water intake' });
  }
});

// Update daily goals
router.put('/goals', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let tracker = await NutritionTracker.findOne({
      userId: req.user.id,
      date: {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    if (!tracker) {
      tracker = new NutritionTracker({
        userId: req.user.id,
        dailyGoals: req.body,
        mealHistory: [],
        waterIntake: 0
      });
    } else {
      tracker.dailyGoals = req.body;
    }

    await tracker.save();
    res.json(tracker);
  } catch (error) {
    console.error('Error updating goals:', error);
    res.status(500).json({ message: 'Error updating goals' });
  }
});

// Remove a meal entry by its subdocument id
router.delete('/meal/:mealId', async (req, res) => {
  try {
    const mealId = req.params.mealId;
    let mealObjectId;
    try {
      mealObjectId = new mongoose.Types.ObjectId(mealId);
    } catch {
      return res.status(400).json({ message: 'Invalid meal id' });
    }

    // Remove the subdocument regardless of date boundaries
    // Find the tracker document that contains this meal
    const ownerDoc = await NutritionTracker.findOne({ 'mealHistory._id': mealObjectId }, { _id: 1, userId: 1 });
    if (!ownerDoc) {
      return res.status(404).json({ message: 'Meal not found' });
    }
    if (ownerDoc.userId.toString() !== req.user.id.toString()) {
      return res.status(404).json({ message: 'Meal not found' });
    }

    await NutritionTracker.updateOne(
      { _id: ownerDoc._id },
      { $pull: { mealHistory: { _id: mealObjectId } } }
    );

    // Return today's tracker snapshot for the UI
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let tracker = await NutritionTracker.findOne({
      userId: req.user.id,
      date: {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    if (!tracker) {
      // If today's tracker doc doesn't exist (all meals may belong to another day)
      tracker = await NutritionTracker.findOne({ userId: req.user.id }).sort({ date: -1 });
    }

    return res.json({
      dailyGoals: tracker?.dailyGoals || {},
      mealHistory: tracker?.mealHistory || [],
      waterIntake: tracker?.waterIntake || 0
    });
  } catch (error) {
    console.error('Error deleting meal:', error);
    res.status(500).json({ message: 'Error deleting meal' });
  }
});

// Get history
router.get('/history', async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const history = await NutritionTracker.find({
      userId: req.user.id,
      date: { $gte: startDate }
    }).sort({ date: -1 });

    res.json(history);
  } catch (error) {
    console.error('Error fetching history:', error);
    res.status(500).json({ message: 'Error fetching history' });
  }
});

module.exports = router; 