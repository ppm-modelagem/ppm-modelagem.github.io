import { trial } from './project.js';
onmessage = ({ data: { job, points } }) => { try { postMessage({ job, test: trial(points) }); } catch (e) { postMessage({ job, error: String(e) }); } };
