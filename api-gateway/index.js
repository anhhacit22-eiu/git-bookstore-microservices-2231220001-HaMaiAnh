import express from 'express';
import morgan from 'morgan';
import { createProxyMiddleware } from 'http-proxy-middleware';

const app = express();
app.set('json spaces', 2);
// Sử dụng log để quan sát request đi qua Gateway
app.use(morgan(process.env.LOG_LEVEL === 'debug' ? 'dev' : 'tiny'));

// 1. Định nghĩa các dịch vụ API trước
const apiRoutes = {
  '/api/users': 'http://user-service:8001',
  '/api/products': 'http://product-service:8002',
  '/api/orders': 'http://order-service:8003',
};

// Vòng lặp đăng ký các Route API
for (const [route, target] of Object.entries(apiRoutes)) {
  app.use(
    route,
    createProxyMiddleware({
      target: target,
      changeOrigin: true,
      // logLeave: 'debug' // Mở cái này nếu muốn soi kỹ request
    })
  );
}

// 2. ĐĂNG KÝ FRONTEND SAU CÙNG
// Việc đặt '/' ở đây giúp đảm bảo nếu không khớp với /api/... thì mới đẩy về Web
app.use(
  '/',
  createProxyMiddleware({
    target: 'http://frontend:3000',
    changeOrigin: true,
  })
);

const PORT = 8000;
app.listen(PORT, () => {
  console.log(`[Bài 3] API Gateway đang chạy tại cổng ${PORT}`);
  console.log(`- Web Frontend: http://localhost:${PORT}`);
  console.log(`- API Products: http://localhost:${PORT}/api/products`);
});