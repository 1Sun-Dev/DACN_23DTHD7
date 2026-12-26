const http = require('http');
const https = require('https');

/**
 * Chuyển tiếp /ollama/* -> Ollama trên máy này, để 1 tunnel ngrok phục vụ cả worker lẫn Ollama.
 * Đặt Host = localhost (Ollama từ chối Host lạ) và bỏ header xác thực của worker.
 */
const createOllamaProxy = (ollamaUrl) => {
  const target = new URL(ollamaUrl);
  const client = target.protocol === 'https:' ? https : http;

  return (req, res) => {
    const path = req.originalUrl.replace(/^\/ollama/, '') || '/';
    const headers = { ...req.headers, host: target.host };
    delete headers.authorization;
    delete headers['ngrok-skip-browser-warning'];

    const upstream = client.request(
      { protocol: target.protocol, hostname: target.hostname, port: target.port, method: req.method, path, headers },
      (up) => {
        res.writeHead(up.statusCode || 502, up.headers);
        up.pipe(res);
      }
    );
    upstream.on('error', (err) => {
      if (res.headersSent) return res.end();
      res.status(502).json({ success: false, message: `Không kết nối được Ollama (${ollamaUrl}): ${err.message}` });
    });
    req.pipe(upstream);
  };
};

module.exports = { createOllamaProxy };
