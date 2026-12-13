import { clearDemoData, seedDemoData } from '../services/demo.service.js';

export async function seed(req, res) {
  const result = await seedDemoData(req.user._id);
  res.status(201).json({ success: true, data: result });
}

export async function clear(req, res) {
  const result = await clearDemoData(req.user._id);
  res.json({ success: true, data: result });
}
