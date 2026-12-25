import { fitAll } from './fit.js';
onmessage = ({ data: { job, points } }) => {
  try { postMessage({ job, results: fitAll(points, (i, n) => postMessage({ job, progress: i / n })) }); }
  catch (e) { postMessage({ job, error: String(e) }); }
};
