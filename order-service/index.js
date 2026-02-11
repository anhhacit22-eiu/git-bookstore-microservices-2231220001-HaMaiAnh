import express from 'express';
import axios from 'axios';
import db from './db.js';
import { connectToBroker, publishMessage } from './broker.js';

const app = express();
app.use(express.json());
// Cấu hình để res.json tự thụt lề 2 khoảng trắng
app.set('json spaces', 2);

// RabbitMQ Init
connectToBroker().catch(err => console.error('Broker init error', err));

// 1. Create order (POST /) - TRỌNG TÂM PART 4
app.post('/', async (req, res) => {
  try {
    // Nhận diện dữ liệu linh hoạt từ Frontend
    const productId = req.body.product_id || req.body.productId;
    const quantity = req.body.quantity;

    // Bước 1: Validate
    if (!productId || !quantity || quantity <= 0) {
      return res.status(400).json({ error: 'Valid productId and positive quantity are required' });
    }

    // Bước 2: Gọi Product Service kiểm tra sản phẩm
    let product;
    try {
      const productResponse = await axios.get(`http://product-service:8002/${productId}`, { timeout: 2000 });
      product = productResponse.data;
    } catch (err) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Bước 3: Lưu vào DB (Đã khớp với bảng thực tế của bạn)
    const result = await db.query(
      'INSERT INTO orders (product_id, quantity, status) VALUES ($1, $2, $3) RETURNING *',
      [productId, quantity, 'PENDING']
    );
    const newOrder = result.rows[0];

    // Bước 4: Publish sự kiện ORDER_CREATED lên RabbitMQ
    try {
      const eventData = {
        event: 'ORDER_CREATED', // Tên sự kiện theo yêu cầu Part 4
        orderId: newOrder.id,
        productId: productId,
        title: product.title,
        quantity: quantity,
        price: product.price
      };
      await publishMessage('order.created', eventData);
      console.log(" [x] Published message to RabbitMQ:", eventData);
    } catch (mqErr) {
      console.error('RabbitMQ Publish Error (vẫn tiếp tục):', mqErr.message);
    }

    // Bước 5: Trả về kết quả (Sử dụng Header để hiện đẹp trên trình duyệt)
    res.setHeader('Content-Type', 'application/json');
    res.status(201).send(JSON.stringify({ message: 'Order created', order: newOrder }, null, 2));

  } catch (err) {
    console.error('Lỗi thực tế:', err);
    res.status(500).json({ error: 'Internal server error', detail: err.message });
  }
});

// List orders - Đã thêm định dạng xuống hàng
app.get('/', async (_req, res) => {
  try {
    const r = await db.query('SELECT * FROM orders ORDER BY id DESC');
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(r.rows, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get order by id
app.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const r = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(r.rows[0], null, 2));
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = 8003;
app.listen(PORT, () => console.log(`Order Service running on ${PORT}`));