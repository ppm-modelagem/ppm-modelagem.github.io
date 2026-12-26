import { fit, MODELS } from './fit.js';
onmessage = ({ data: { job, i, points } }) => {
  try { postMessage({ job, i, r: fit(MODELS[i], points) }); }
  catch (e) { postMessage({ job, error: String(e) }); }
};
