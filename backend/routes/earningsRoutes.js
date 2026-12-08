const express = require('express');
const earningsController = require('../controllers/earningsController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorize('partner', 'admin'));

router.get('/', earningsController.getEarningsList);
router.get('/summary', earningsController.getEarningsSummary);

module.exports = router;
