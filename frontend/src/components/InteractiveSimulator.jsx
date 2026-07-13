import { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';

// Keyword map: tab → keywords to match against chapter topics/title
// Works for any book domain dynamically — no hardcoded chapter numbers
const TAB_KEYWORD_MAP = [
  {
    tab: 'regression',
    keywords: ['regression', 'linear regression', 'least squares', 'r-squared', 'r squared', 'scatter', 'correlation', 'prediction interval', 'beta']
  },
  {
    tab: 'clt',
    keywords: ['central limit theorem', 'clt', 'sampling distribution', 'sampling statistics', 'law of large numbers']
  },
  {
    tab: 'dist',
    keywords: ['binomial', 'poisson', 'normal distribution', 'exponential distribution', 'distribution', 'gamma', 'chi-square', 'weibull', 'hypergeometric', 't-distribution', 'special random']
  },
  {
    tab: 'coin',
    keywords: ['probability', 'sample space', 'random variable', 'expectation', 'variance', 'bayes', 'axiom', 'event', 'independence']
  },
  {
    tab: 'stats',
    keywords: ['descriptive', 'histogram', 'mean', 'median', 'frequency', 'standard deviation', 'statistics', 'data', 'anova', 'goodness of fit']
  }
];

// Resolve best simulator tab from chapter metadata (topics array + title string)
function resolveTabFromChapterMeta(chapterMeta) {
  if (!chapterMeta) return 'dist'; // default

  const haystack = [
    ...(chapterMeta.topics || []),
    chapterMeta.title || ''
  ].join(' ').toLowerCase();

  for (const { tab, keywords } of TAB_KEYWORD_MAP) {
    if (keywords.some(kw => haystack.includes(kw))) {
      return tab;
    }
  }
  return 'dist'; // final default
}

export default function InteractiveSimulator({ chapterMeta, activeChapterNum, bookDomain }) {
  const [activeTab, setActiveTab] = useState('dist');

  // Dynamically resolve the best tab from chapter topics/title — works for any book
  useEffect(() => {
    Promise.resolve().then(() => {
      const resolved = resolveTabFromChapterMeta(chapterMeta);
      setActiveTab(resolved);
    });
  }, [chapterMeta]);

  // ===== 1. Descriptive Stats State =====
  const [statsInput, setStatsInput] = useState('3.2, 4.5, 4.5, 5.0, 6.1, 6.1, 6.1, 7.8, 8.2, 9.5');
  const [statsResults, setStatsResults] = useState({ mean: 0, median: 0, variance: 0, stdDev: 0, raw: [] });

  // ===== 2. Coin Tossing LLN State =====
  const [coinTosses, setCoinTosses] = useState(300);
  const [coinHistory, setCoinHistory] = useState([]);

  // ===== 3. Distribution Curve State =====
  const [distType, setDistType] = useState('normal'); // 'normal', 'exponential', 'binomial', 'poisson'
  const [normMean, setNormMean] = useState(0);
  const [normStd, setNormStd] = useState(2);
  const [expLambda, setExpLambda] = useState(1);
  const [binN, setBinN] = useState(20);
  const [binP, setBinP] = useState(0.5);
  const [poiLambda, setPoiLambda] = useState(5);

  // ===== 4. CLT State =====
  const [cltSampleSize, setCltSampleSize] = useState(10);
  const [cltTrials, setCltTrials] = useState(500);
  const [cltData, setCltData] = useState([]);

  // ===== 5. Linear Regression State =====
  const [regressionPoints, setRegressionPoints] = useState([
    { x: 100, y: 150 },
    { x: 200, y: 120 },
    { x: 300, y: 90 },
    { x: 400, y: 50 }
  ]);
  const [regressionEquation, setRegressionEquation] = useState({ beta1: 0, beta0: 0, r2: 0 });

  const canvasRef = useRef(null);

  // ===== SIMULATORS IMPLEMENTATION =====

  // A. Descriptive Stats Computation
  const calculateDescriptiveStats = useCallback(() => {
    const raw = statsInput
      .split(',')
      .map(v => parseFloat(v.trim()))
      .filter(v => !isNaN(v));

    if (raw.length === 0) return;

    const sorted = [...raw].sort((a, b) => a - b);
    const n = sorted.length;
    
    // Mean
    const mean = raw.reduce((s, v) => s + v, 0) / n;
    
    // Median
    const median = n % 2 !== 0 
      ? sorted[Math.floor(n / 2)] 
      : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

    // Variance & StdDev
    let variance = 0;
    if (n > 1) {
      const sqDiffs = raw.reduce((s, v) => s + Math.pow(v - mean, 2), 0);
      variance = sqDiffs / (n - 1);
    }
    const stdDev = Math.sqrt(variance);

    setStatsResults({
      mean: parseFloat(mean.toFixed(3)),
      median: parseFloat(median.toFixed(3)),
      variance: parseFloat(variance.toFixed(3)),
      stdDev: parseFloat(stdDev.toFixed(3)),
      raw: sorted
    });
  }, [statsInput]);

  useEffect(() => {
    if (activeTab === 'stats') {
      Promise.resolve().then(() => {
        calculateDescriptiveStats();
      });
    }
  }, [statsInput, activeTab, calculateDescriptiveStats]);

  // B. Coin Toss Simulation
  const runCoinTossSimulation = useCallback(() => {
    const history = [];
    let headsCount = 0;
    for (let i = 1; i <= coinTosses; i++) {
      if (Math.random() < 0.5) {
        headsCount++;
      }
      history.push(headsCount / i);
    }
    setCoinHistory(history);
  }, [coinTosses]);

  useEffect(() => {
    if (activeTab === 'coin') {
      Promise.resolve().then(() => {
        runCoinTossSimulation();
      });
    }
  }, [coinTosses, activeTab, runCoinTossSimulation]);

  // C. CLT Simulation
  const runCltSimulation = useCallback(() => {
    const means = [];
    for (let t = 0; t < cltTrials; t++) {
      let sum = 0;
      for (let s = 0; s < cltSampleSize; s++) {
        sum += Math.random(); // Uniform [0,1]
      }
      means.push(sum / cltSampleSize);
    }
    setCltData(means);
  }, [cltSampleSize, cltTrials]);

  useEffect(() => {
    if (activeTab === 'clt') {
      Promise.resolve().then(() => {
        runCltSimulation();
      });
    }
  }, [cltSampleSize, cltTrials, activeTab, runCltSimulation]);

  // D. Linear Regression Calculation
  const calculateRegression = useCallback(() => {
    const n = regressionPoints.length;
    if (n < 2) {
      setRegressionEquation({ beta1: 0, beta0: 0, r2: 0 });
      return;
    }

    const sumX = regressionPoints.reduce((s, p) => s + p.x, 0);
    const sumY = regressionPoints.reduce((s, p) => s + p.y, 0);
    const meanX = sumX / n;
    const meanY = sumY / n;

    let num = 0;
    let den = 0;
    let tss = 0;
    let rss = 0;

    regressionPoints.forEach(p => {
      num += (p.x - meanX) * (p.y - meanY);
      den += Math.pow(p.x - meanX, 2);
      tss += Math.pow(p.y - meanY, 2);
    });

    const beta1 = den !== 0 ? num / den : 0;
    const beta0 = meanY - beta1 * meanX;

    regressionPoints.forEach(p => {
      const predY = beta0 + beta1 * p.x;
      rss += Math.pow(p.y - predY, 2);
    });

    const r2 = tss !== 0 ? 1 - (rss / tss) : 0;

    setRegressionEquation({
      beta1: parseFloat(beta1.toFixed(3)),
      beta0: parseFloat(beta0.toFixed(1)),
      r2: parseFloat(r2.toFixed(3))
    });
  }, [regressionPoints]);

  useEffect(() => {
    if (activeTab === 'regression') {
      Promise.resolve().then(() => {
        calculateRegression();
      });
    }
  }, [regressionPoints, activeTab, calculateRegression]);

  // E. Render Graph Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    ctx.clearRect(0, 0, width, height);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)';
    const textColor = isDark ? '#94a3b8' : '#62615a';
    const primaryColor = isDark ? '#38bdf8' : '#0e7278';
    const secondaryColor = isDark ? '#c084fc' : '#7033a8';
    const accentColor = isDark ? '#fb923c' : '#c96200';

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.fillStyle = textColor;
    ctx.font = '10px sans-serif';

    const padding = { top: 25, right: 30, bottom: 35, left: 45 };
    const graphWidth = width - padding.left - padding.right;
    const graphHeight = height - padding.top - padding.bottom;

    if (activeTab === 'stats') {
      // ===== DRAW HISTOGRAM OF RAW STATS DATA =====
      const data = statsResults.raw;
      if (data.length === 0) return;

      const minVal = data[0];
      const maxVal = data[data.length - 1];
      const range = maxVal - minVal || 1.0;

      const numBins = Math.max(3, Math.min(8, Math.ceil(Math.sqrt(data.length))));
      const binWidthVal = range / numBins;
      const bins = Array(numBins).fill(0);

      data.forEach(val => {
        let idx = Math.floor((val - minVal) / binWidthVal);
        if (idx >= numBins) idx = numBins - 1;
        bins[idx]++;
      });

      const maxBinCount = Math.max(...bins) || 1;

      // Draw horizontal grids
      for (let i = 0; i <= 4; i++) {
        const y = padding.top + (graphHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();

        const countVal = Math.round(maxBinCount - (maxBinCount / 4) * i);
        ctx.fillText(countVal, 15, y + 3);
      }

      // Draw bars
      const barWidth = graphWidth / numBins;
      bins.forEach((count, idx) => {
        const barHeight = (count / maxBinCount) * graphHeight;
        const x = padding.left + idx * barWidth;
        const y = padding.top + graphHeight - barHeight;

        ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.2)' : 'rgba(14, 114, 120, 0.15)';
        ctx.beginPath();
        ctx.roundRect(x + 2, y, barWidth - 4, barHeight, [4, 4, 0, 0]);
        ctx.fill();
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      // Draw X axis values
      ctx.textAlign = 'center';
      for (let i = 0; i <= numBins; i++) {
        const val = minVal + binWidthVal * i;
        const x = padding.left + i * barWidth;
        ctx.fillText(val.toFixed(1), x, padding.top + graphHeight + 15);
      }
      ctx.fillText('Intervals', padding.left + graphWidth / 2, padding.top + graphHeight + 28);

    } else if (activeTab === 'coin') {
      // ===== DRAW COIN TOSS LLN CHART =====
      if (coinHistory.length === 0) return;

      // Draw horizontal grids (0.0 to 1.0)
      for (let i = 0; i <= 4; i++) {
        const y = padding.top + (graphHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();

        const probVal = (1.0 - 0.25 * i).toFixed(2);
        ctx.fillText(probVal, 15, y + 3);
      }

      // Draw theoretical 0.5 dashed line
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      const y05 = padding.top + graphHeight / 2;
      ctx.moveTo(padding.left, y05);
      ctx.lineTo(width - padding.right, y05);
      ctx.stroke();
      ctx.setLineDash([]); // clear dash

      // Plot rolling head ratios
      ctx.beginPath();
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2;
      coinHistory.forEach((ratio, idx) => {
        const cx = padding.left + (idx / coinHistory.length) * graphWidth;
        const cy = padding.top + graphHeight - ratio * graphHeight;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();

      // Label X-Axis
      ctx.textAlign = 'center';
      for (let i = 0; i <= 5; i++) {
        const x = padding.left + (graphWidth / 5) * i;
        const trialVal = Math.round((coinTosses / 5) * i);
        ctx.fillText(trialVal, x, padding.top + graphHeight + 15);
      }
      ctx.fillText('Number of Tosses (n)', padding.left + graphWidth / 2, padding.top + graphHeight + 28);

    } else if (activeTab === 'dist') {
      // ===== DRAW DISTRIBUTION DENSITY OR PMF STEMS =====
      if (distType === 'normal') {
        const xMin = -10, xMax = 10;
        const normPDF = (x, m, s) => (1 / (s * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * Math.pow((x - m) / s, 2));
        
        // Draw grid
        for (let i = 0; i <= 4; i++) {
          const y = padding.top + (graphHeight / 4) * i;
          ctx.beginPath();
          ctx.moveTo(padding.left, y);
          ctx.lineTo(width - padding.right, y);
          ctx.stroke();
        }

        ctx.beginPath();
        const steps = 120;
        for (let i = 0; i <= steps; i++) {
          const x = xMin + ((xMax - xMin) / steps) * i;
          const pdfVal = normPDF(x, normMean, normStd);
          const cx = padding.left + (i / steps) * graphWidth;
          // scaling factor: max normal density height is 0.4 approx
          const cy = padding.top + graphHeight - (pdfVal / 0.5) * graphHeight;
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        // X labels
        ctx.textAlign = 'center';
        for (let i = 0; i <= 4; i++) {
          const x = padding.left + (graphWidth / 4) * i;
          const label = (xMin + ((xMax - xMin) / 4) * i).toFixed(0);
          ctx.fillText(label, x, padding.top + graphHeight + 15);
        }
        ctx.fillText(`Normal Distribution Curve (μ: ${normMean}, σ: ${normStd})`, padding.left + graphWidth / 2, padding.top + graphHeight + 28);

      } else if (distType === 'exponential') {
        const xMax = 8;
        const expPDF = (x, l) => l * Math.exp(-l * x);

        for (let i = 0; i <= 4; i++) {
          const y = padding.top + (graphHeight / 4) * i;
          ctx.beginPath();
          ctx.moveTo(padding.left, y);
          ctx.lineTo(width - padding.right, y);
          ctx.stroke();
        }

        ctx.beginPath();
        const steps = 100;
        const maxValScale = Math.max(1.5, expLambda);
        for (let i = 0; i <= steps; i++) {
          const x = (xMax / steps) * i;
          const pdfVal = expPDF(x, expLambda);
          const cx = padding.left + (i / steps) * graphWidth;
          const cy = padding.top + graphHeight - (pdfVal / maxValScale) * graphHeight;
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        ctx.strokeStyle = secondaryColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        for (let i = 0; i <= 4; i++) {
          const x = padding.left + (graphWidth / 4) * i;
          const label = ((xMax / 4) * i).toFixed(1);
          ctx.fillText(label, x, padding.top + graphHeight + 15);
        }
        ctx.fillText(`Exponential Distribution PDF (λ: ${expLambda})`, padding.left + graphWidth / 2, padding.top + graphHeight + 28);

      } else if (distType === 'binomial') {
        // PMF stems
        const factorial = (num) => (num <= 1 ? 1 : num * factorial(num - 1));
        const nCr = (n, r) => factorial(n) / (factorial(r) * factorial(n - r));
        const binPMF = (k, n, p) => nCr(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);

        const pmfs = [];
        let maxPmf = 0;
        for (let k = 0; k <= binN; k++) {
          const val = binPMF(k, binN, binP);
          pmfs.push(val);
          if (val > maxPmf) maxPmf = val;
        }

        const yMaxScale = Math.max(0.2, maxPmf * 1.1);
        for (let i = 0; i <= 4; i++) {
          const y = padding.top + (graphHeight / 4) * i;
          ctx.beginPath();
          ctx.moveTo(padding.left, y);
          ctx.lineTo(width - padding.right, y);
          ctx.stroke();
        }

        const stemSpacing = graphWidth / (binN || 1);
        pmfs.forEach((val, k) => {
          const cx = padding.left + k * stemSpacing;
          const cy = padding.top + graphHeight - (val / yMaxScale) * graphHeight;

          // Draw stem line
          ctx.beginPath();
          ctx.moveTo(cx, padding.top + graphHeight);
          ctx.lineTo(cx, cy);
          ctx.strokeStyle = primaryColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Draw dot
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
          ctx.fillStyle = accentColor;
          ctx.fill();
        });

        ctx.textAlign = 'center';
        const labelInterval = Math.max(1, Math.floor(binN / 6));
        for (let k = 0; k <= binN; k += labelInterval) {
          const x = padding.left + k * stemSpacing;
          ctx.fillText(k, x, padding.top + graphHeight + 15);
        }
        ctx.fillText(`Binomial Distribution PMF (n: ${binN}, p: ${binP})`, padding.left + graphWidth / 2, padding.top + graphHeight + 28);

      } else if (distType === 'poisson') {
        const factorial = (num) => (num <= 1 ? 1 : num * factorial(num - 1));
        const poiPMF = (k, l) => (Math.pow(l, k) * Math.exp(-l)) / factorial(k);

        const pmfs = [];
        let maxPmf = 0;
        const xMaxRange = Math.max(15, Math.ceil(poiLambda * 2.2));
        for (let k = 0; k <= xMaxRange; k++) {
          const val = poiPMF(k, poiLambda);
          pmfs.push(val);
          if (val > maxPmf) maxPmf = val;
        }

        const yMaxScale = Math.max(0.1, maxPmf * 1.1);
        for (let i = 0; i <= 4; i++) {
          const y = padding.top + (graphHeight / 4) * i;
          ctx.beginPath();
          ctx.moveTo(padding.left, y);
          ctx.lineTo(width - padding.right, y);
          ctx.stroke();
        }

        const stemSpacing = graphWidth / xMaxRange;
        pmfs.forEach((val, k) => {
          const cx = padding.left + k * stemSpacing;
          const cy = padding.top + graphHeight - (val / yMaxScale) * graphHeight;

          // Draw stem line
          ctx.beginPath();
          ctx.moveTo(cx, padding.top + graphHeight);
          ctx.lineTo(cx, cy);
          ctx.strokeStyle = secondaryColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Draw dot
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
          ctx.fillStyle = primaryColor;
          ctx.fill();
        });

        ctx.textAlign = 'center';
        const labelInterval = Math.max(1, Math.floor(xMaxRange / 6));
        for (let k = 0; k <= xMaxRange; k += labelInterval) {
          const x = padding.left + k * stemSpacing;
          ctx.fillText(k, x, padding.top + graphHeight + 15);
        }
        ctx.fillText(`Poisson Distribution PMF (λ: ${poiLambda})`, padding.left + graphWidth / 2, padding.top + graphHeight + 28);
      }

    } else if (activeTab === 'clt') {
      // ===== DRAW CENTRAL LIMIT THEOREM HISTOGRAM =====
      if (cltData.length === 0) return;

      const numBins = Math.min(20, Math.ceil(Math.sqrt(cltTrials)));
      const bins = Array(numBins).fill(0);
      
      cltData.forEach(val => {
        let binIdx = Math.floor(val * numBins);
        if (binIdx >= numBins) binIdx = numBins - 1;
        if (binIdx < 0) binIdx = 0;
        bins[binIdx]++;
      });

      const maxBinVal = Math.max(...bins);
      ctx.textAlign = 'right';

      for (let i = 0; i <= 4; i++) {
        const y = padding.top + (graphHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
        const labelVal = Math.round(maxBinVal - (maxBinVal / 4) * i);
        ctx.fillText(labelVal, padding.left - 8, y + 3);
      }

      const barWidth = graphWidth / numBins;
      bins.forEach((count, idx) => {
        const barHeight = (count / maxBinVal) * graphHeight;
        const x = padding.left + idx * barWidth;
        const y = padding.top + graphHeight - barHeight;

        ctx.fillStyle = isDark ? 'rgba(192, 132, 252, 0.25)' : 'rgba(112, 51, 168, 0.15)';
        ctx.beginPath();
        ctx.roundRect(x + 1, y, barWidth - 2, barHeight, [3, 3, 0, 0]);
        ctx.fill();
        ctx.strokeStyle = secondaryColor;
        ctx.stroke();
      });

      ctx.textAlign = 'center';
      for (let i = 0; i <= 5; i++) {
        const x = padding.left + (graphWidth / 5) * i;
        ctx.fillText((i / 5).toFixed(1), x, padding.top + graphHeight + 15);
      }
      ctx.fillText(`CLT Uniform Mean (n: ${cltSampleSize}, trials: ${cltTrials})`, padding.left + graphWidth / 2, padding.top + graphHeight + 28);

    } else if (activeTab === 'regression') {
      // ===== DRAW SCATTER PLOT & LEAST-SQUARES REGRESSION LINE =====
      // Draw grid
      for (let i = 1; i < 5; i++) {
        const x = padding.left + (graphWidth / 5) * i;
        ctx.beginPath();
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, padding.top + graphHeight);
        ctx.stroke();

        const y = padding.top + (graphHeight / 5) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
      }

      // Render regression line if we have at least 2 points
      if (regressionPoints.length >= 2) {
        const { beta1, beta0 } = regressionEquation;
        
        ctx.beginPath();
        ctx.lineWidth = 3;
        ctx.strokeStyle = primaryColor;
        
        // Find line points corresponding to border boundaries
        const startX = padding.left;
        const endX = width - padding.right;
        
        const canvasXToCoord = (cx) => cx - padding.left;
        const coordYToCanvas = (cy) => padding.top + graphHeight - cy;
        
        const yStart = beta0 + beta1 * canvasXToCoord(startX);
        const yEnd = beta0 + beta1 * canvasXToCoord(endX);
        
        ctx.moveTo(startX, coordYToCanvas(yStart));
        ctx.lineTo(endX, coordYToCanvas(yEnd));
        ctx.stroke();
      }

      // Draw entered data points
      regressionPoints.forEach((p, idx) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, 2 * Math.PI);
        ctx.fillStyle = secondaryColor;
        ctx.fill();
        ctx.strokeStyle = isDark ? '#fff' : '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.fillText(`P${idx+1}`, p.x + 8, p.y - 4);
      });

      if (regressionPoints.length === 0) {
        ctx.textAlign = 'center';
        ctx.fillText('Interactive Regression: Click in this box to plot coordinates', width / 2, height / 2);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText('Click to plot coordinate points', padding.left + graphWidth / 2, padding.top + graphHeight + 25);
      }
    }
  }, [activeTab, statsResults, coinHistory, coinTosses, distType, normMean, normStd, expLambda, binN, binP, poiLambda, cltSampleSize, cltTrials, cltData, regressionPoints, regressionEquation]);

  // Handle canvas click to plot regression points
  const handleCanvasClick = (e) => {
    if (activeTab !== 'regression') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Boundary constraints
    const padding = { top: 25, right: 30, bottom: 35, left: 45 };
    if (x < padding.left || x > rect.width - padding.right || y < padding.top || y > rect.height - padding.bottom) {
      return;
    }

    setRegressionPoints(prev => [...prev, { x, y }]);
  };

  if (bookDomain !== 'mathematics' && bookDomain !== 'science') {
    return null;
  }

  return (
    <div className="simulator-container glass-effect" style={{
      borderRadius: 'var(--radius-lg)',
      padding: 'var(--space-4)',
      marginTop: 'var(--space-5)',
      border: '1px solid var(--color-border)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-3)'
    }}>
      {/* Selector Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', borderBottom: '1px solid var(--color-divider)', paddingBottom: 'var(--space-2)' }}>
        <button 
          onClick={() => setActiveTab('stats')}
          className={`btn-view-mode ${activeTab === 'stats' ? 'active' : ''}`}
          style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 700 }}
        >
          Descriptive Statistics
        </button>
        <button 
          onClick={() => setActiveTab('coin')}
          className={`btn-view-mode ${activeTab === 'coin' ? 'active' : ''}`}
          style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 700 }}
        >
          Law of Large Numbers
        </button>
        <button 
          onClick={() => setActiveTab('dist')}
          className={`btn-view-mode ${activeTab === 'dist' ? 'active' : ''}`}
          style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 700 }}
        >
          Distribution Plotter
        </button>
        <button 
          onClick={() => setActiveTab('clt')}
          className={`btn-view-mode ${activeTab === 'clt' ? 'active' : ''}`}
          style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 700 }}
        >
          Central Limit Theorem
        </button>
        <button 
          onClick={() => setActiveTab('regression')}
          className={`btn-view-mode ${activeTab === 'regression' ? 'active' : ''}`}
          style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 700 }}
        >
          Linear Regression
        </button>
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 'var(--space-4)' }} className="simulator-grid">
        {/* Graph Canvas */}
        <div style={{ background: 'rgba(0,0,0,0.1)', borderRadius: 'var(--radius-md)', padding: 'var(--space-1)', minHeight: '220px', position: 'relative' }}>
          <canvas 
            ref={canvasRef} 
            onClick={handleCanvasClick}
            style={{ width: '100%', height: '220px', display: 'block', cursor: activeTab === 'regression' ? 'crosshair' : 'default' }} 
          />
        </div>

        {/* Sliders and Info Control Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', justifyContent: 'center', minWidth: '0' }} className="simulator-controls">
          {activeTab === 'stats' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700 }}>Data Values (Comma-separated)</span>
                <input 
                  type="text" 
                  value={statsInput} 
                  onChange={(e) => setStatsInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '11px',
                    color: 'var(--color-text)',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                <div style={{ background: 'var(--color-surface-offset)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '9px', color: 'var(--color-text-faint)', fontWeight: 800 }}>MEAN (x̄)</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-primary)' }}>{statsResults.mean}</div>
                </div>
                <div style={{ background: 'var(--color-surface-offset)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '9px', color: 'var(--color-text-faint)', fontWeight: 800 }}>MEDIAN</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-purple)' }}>{statsResults.median}</div>
                </div>
                <div style={{ background: 'var(--color-surface-offset)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '9px', color: 'var(--color-text-faint)', fontWeight: 800 }}>VARIANCE (s²)</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-success)' }}>{statsResults.variance}</div>
                </div>
                <div style={{ background: 'var(--color-surface-offset)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '9px', color: 'var(--color-text-faint)', fontWeight: 800 }}>STD DEV (s)</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-gold)' }}>{statsResults.stdDev}</div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'coin' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '4px' }}>
                  <span>Toss Count</span>
                  <span style={{ color: 'var(--color-primary)' }}>{coinTosses}</span>
                </div>
                <input 
                  type="range" 
                  min="50" 
                  max="1000" 
                  step="25"
                  value={coinTosses}
                  onChange={(e) => setCoinTosses(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                />
              </div>

              <div style={{ background: 'var(--color-surface-offset)', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', fontSize: '11px', lineHeight: 1.4 }}>
                <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>Law of Large Numbers:</span>
                <p style={{ color: 'var(--color-text-muted)', fontSize: '10px', marginTop: '2px' }}>
                  As sample trials increase, the experimental relative frequency converges to the theoretical probability of $p=0.50$.
                </p>
              </div>

              <button 
                onClick={runCoinTossSimulation}
                className="btn-add-keyword"
                style={{ width: '100%', justifyContent: 'center', height: '34px', gap: '6px' }}
              >
                <RefreshCw size={12} /> Re-toss Coin
              </button>
            </>
          )}

          {activeTab === 'dist' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700 }}>Distribution Model</span>
                <select 
                  value={distType}
                  onChange={(e) => setDistType(e.target.value)}
                  style={{
                    padding: '4px 8px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '11px',
                    color: 'var(--color-text)',
                    outline: 'none',
                    fontWeight: 700
                  }}
                >
                  <option value="normal">Normal (Continuous)</option>
                  <option value="exponential">Exponential (Continuous)</option>
                  <option value="binomial">Binomial (Discrete)</option>
                  <option value="poisson">Poisson (Discrete)</option>
                </select>
              </div>

              {distType === 'normal' && (
                <>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                      <span>Mean (μ)</span>
                      <span style={{ color: 'var(--color-primary)' }}>{normMean}</span>
                    </div>
                    <input 
                      type="range" 
                      min="-5" 
                      max="5" 
                      value={normMean}
                      onChange={(e) => setNormMean(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                      <span>Std Dev (σ)</span>
                      <span style={{ color: 'var(--color-primary)' }}>{normStd}</span>
                    </div>
                    <input 
                      type="range" 
                      min="1" 
                      max="4" 
                      step="0.5"
                      value={normStd}
                      onChange={(e) => setNormStd(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                    />
                  </div>
                </>
              )}

              {distType === 'exponential' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                    <span>Rate (λ)</span>
                    <span style={{ color: 'var(--color-purple)' }}>{expLambda}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.2" 
                    max="2.5" 
                    step="0.1"
                    value={expLambda}
                    onChange={(e) => setExpLambda(parseFloat(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--color-purple)' }}
                  />
                </div>
              )}

              {distType === 'binomial' && (
                <>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                      <span>Trials (n)</span>
                      <span style={{ color: 'var(--color-orange)' }}>{binN}</span>
                    </div>
                    <input 
                      type="range" 
                      min="5" 
                      max="40" 
                      value={binN}
                      onChange={(e) => setBinN(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--color-orange)' }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                      <span>Probability (p)</span>
                      <span style={{ color: 'var(--color-orange)' }}>{binP.toFixed(2)}</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.1" 
                      max="0.9" 
                      step="0.05"
                      value={binP}
                      onChange={(e) => setBinP(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--color-orange)' }}
                    />
                  </div>
                </>
              )}

              {distType === 'poisson' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '2px' }}>
                    <span>Rate (λ)</span>
                    <span style={{ color: 'var(--color-primary)' }}>{poiLambda}</span>
                  </div>
                  <input 
                    type="range" 
                    min="1" 
                    max="15" 
                    value={poiLambda}
                    onChange={(e) => setPoiLambda(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                  />
                </div>
              )}
            </>
          )}

          {activeTab === 'clt' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '4px' }}>
                  <span>Sample Size (n)</span>
                  <span style={{ color: 'var(--color-primary)' }}>{cltSampleSize}</span>
                </div>
                <input 
                  type="range" 
                  min="2" 
                  max="40" 
                  value={cltSampleSize}
                  onChange={(e) => setCltSampleSize(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '4px' }}>
                  <span>Simulated Trials</span>
                  <span style={{ color: 'var(--color-primary)' }}>{cltTrials}</span>
                </div>
                <input 
                  type="range" 
                  min="50" 
                  max="1000" 
                  step="50"
                  value={cltTrials}
                  onChange={(e) => setCltTrials(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--color-primary)' }}
                />
              </div>

              <button 
                onClick={runCltSimulation}
                className="btn-add-keyword"
                style={{ width: '100%', justifyContent: 'center', height: '34px', gap: '6px' }}
              >
                <RefreshCw size={12} /> Run Simulation
              </button>
            </>
          )}

          {activeTab === 'regression' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10px', color: 'var(--color-text-faint)', fontWeight: 800 }}>REGRESSION FORMULA</span>
                <div style={{ 
                  background: 'var(--color-surface-offset)', 
                  padding: '8px 10px', 
                  borderRadius: 'var(--radius-sm)', 
                  fontFamily: 'monospace', 
                  fontSize: '11px',
                  fontWeight: 700,
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-primary)'
                }}>
                  {regressionPoints.length >= 2 
                    ? `y = ${regressionEquation.beta1}x + ${regressionEquation.beta0}`
                    : 'Awaiting points...'}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '4px' }}>
                <div style={{ background: 'var(--color-surface-offset)', padding: '4px 6px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '8px', color: 'var(--color-text-faint)', fontWeight: 800 }}>SLOPE (β₁)</div>
                  <div style={{ fontSize: '11px', fontWeight: 700 }}>{regressionEquation.beta1}</div>
                </div>
                <div style={{ background: 'var(--color-surface-offset)', padding: '4px 6px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '8px', color: 'var(--color-text-faint)', fontWeight: 800 }}>INTERCEPT (β₀)</div>
                  <div style={{ fontSize: '11px', fontWeight: 700 }}>{regressionEquation.beta0}</div>
                </div>
                <div style={{ background: 'var(--color-surface-offset)', padding: '4px 6px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', gridColumn: 'span 2' }}>
                  <div style={{ fontSize: '8px', color: 'var(--color-text-faint)', fontWeight: 800 }}>COEFF OF DETERMINATION (R²)</div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-success)' }}>{regressionEquation.r2}</div>
                </div>
              </div>

              <button 
                onClick={() => setRegressionPoints([])}
                className="btn-concept-action delete"
                style={{ width: '100%', height: '32px', fontSize: '11px', fontWeight: 700, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}
              >
                Clear Points
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
