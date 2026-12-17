require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const crypto = require('crypto');
const Booking = require('./models/Booking');
const SlotCapacity = require('./models/SlotCapacity');

const app = express();
const PORT = process.env.PORT || 3000;
const SLOT_CAPACITY = Math.max(1, Number.parseInt(process.env.SLOT_CAPACITY, 10) || 3);
const VALID_SERVICE_IDS = new Set(["h1","h2","h3","h4","h5","h6","h7","h8","h9","s1","s2","s3","s4","s5","s6","s7","n1","n2","n3","n4","n5","n6","n7","m1","m2","m3","m4","m5","m6","sp1","sp2","sp3","sp4","sp5","sp6","w1","w2","w3","w4","w5","w6","w7","w8"]);
const TIMES = ['10:00 AM','10:30 AM','11:00 AM','11:30 AM','1:00 PM','1:30 PM','2:00 PM','2:30 PM','3:00 PM','4:00 PM','5:00 PM'];
const origins = (process.env.CORS_ORIGIN || 'http://localhost:5500,http://127.0.0.1:5500,http://localhost:8080,http://127.0.0.1:8080').split(',').map(v => v.trim()).filter(Boolean);

app.use(cors({ credentials:true, origin(origin, callback) {
  if (!origin || origins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin is not allowed by CORS'));
}}));
app.use(express.json({ limit: '10kb' }));

function todayInIndia() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + 'T00:00:00.000Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === date;
}
function currentIndiaMinutes() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}
function slotMinutes(label) {
  const match = /^([0-9]{1,2}):([0-9]{2}) (AM|PM)$/.exec(label);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3] === 'PM') hour += 12;
  return hour * 60 + Number(match[2]);
}
function normalizePhone(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return '+91' + digits;
  if (/^91[6-9]\d{9}$/.test(digits)) return '+' + digits;
  if (raw.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) return '+' + digits;
  return null;
}
function validate(body) {
  const { serviceId, date, time, user } = body || {};
  if (typeof serviceId !== 'string' || !VALID_SERVICE_IDS.has(serviceId)) return 'Please select a valid service.';
  if (!validDate(date) || date < todayInIndia()) return 'Please select a valid future date.';
  if (new Date(date + 'T00:00:00.000Z').getUTCDay() === 1) return 'The salon is closed on Mondays.';
  if (!TIMES.includes(time)) return 'Please select a valid appointment time.';
  if (date === todayInIndia() && slotMinutes(time) <= currentIndiaMinutes()) return 'Please choose a future appointment time.';
  if (!user || typeof user.name !== 'string' || !user.name.trim() || user.name.trim().length > 80) return 'Please enter your name.';
  if (user.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(user.email).trim())) return 'Please enter a valid email address.';
  if (!normalizePhone(user.phone)) return 'Please enter a valid mobile number.';
  if (user.notes && String(user.notes).length > 500) return 'Notes cannot exceed 500 characters.';
  return null;
}

const SERVICE_DETAILS = {
  h1:{name:'Signature Haircut & Style',price:899},h2:{name:'Layers & Cut (for length)',price:1299},h3:{name:'Blow Dry & Styling',price:599},h4:{name:'Hair Color - Single Process',price:2499},h5:{name:'Hair Color - Roots Only Touch-up',price:1499},h6:{name:'Balayage / Highlights',price:4999},h7:{name:'Keratin Hair Smoothening',price:5999},h8:{name:'Protein Treatment (Conditioning)',price:1299},h9:{name:'Hair Spa (Deep Conditioning)',price:999},
  s1:{name:'Classic European Facial',price:1499},s2:{name:'Hydrating Facial with Hyaluronic Acid',price:1999},s3:{name:'Gold Radiance Facial',price:2499},s4:{name:'Anti-Ageing Facial',price:2999},s5:{name:'De-Tan Treatment',price:999},s6:{name:'Body Polishing (Full Body)',price:1799},s7:{name:'Chemical Peel 30% Glycolic',price:1499},
  n1:{name:'Classic Manicure',price:599},n2:{name:'Gel Manicure',price:999},n3:{name:'Acrylic Nails (Full Set)',price:1499},n4:{name:'Classic Pedicure',price:699},n5:{name:'Gel Pedicure',price:999},n6:{name:'Nail Art (per hand, simple)',price:499},n7:{name:'Nail Art (per hand, complex)',price:799},
  m1:{name:'Everyday Makeup (natural look)',price:1499},m2:{name:'Party/Evening Makeup (glam)',price:2499},m3:{name:'Bridal Makeup (Trial)',price:3999},m4:{name:'Bridal Makeup (Wedding Day)',price:9999},m5:{name:'HD Airbrush Makeup',price:3499},m6:{name:'Makeup with Hair Styling',price:4999},
  sp1:{name:'Swedish Full Body Massage (30 min)',price:899},sp2:{name:'Swedish Full Body Massage (60 min)',price:1499},sp3:{name:'Hot Stone Massage',price:1999},sp4:{name:'Aromatherapy Massage (90 min)',price:2499},sp5:{name:'Head & Shoulder Massage',price:599},sp6:{name:'Body Polishing with Oil Massage',price:1799},
  w1:{name:'Threading - Eyebrows',price:149},w2:{name:'Threading - Upper Lip',price:99},w3:{name:'Threading - Full Face',price:299},w4:{name:'Wax - Full Legs',price:499},w5:{name:'Wax - Underarms',price:199},w6:{name:'Wax - Bikini Line',price:299},w7:{name:'Wax - Brazilian (Full)',price:599},w8:{name:'Wax - Face (upper lip, chin, cheeks)',price:299}
};
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
async function sendEmail({to,subject,html}) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !to) return 'not_configured';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{ Authorization:'Bearer '+process.env.RESEND_API_KEY, 'Content-Type':'application/json' },
      body:JSON.stringify({ from:process.env.EMAIL_FROM, to:[to], subject, html })
    });
    if (!response.ok) {
      console.error('Email provider rejected message:', response.status, await response.text());
      return 'failed';
    }
    return 'sent';
  } catch (error) {
    console.error('Email delivery failed:', error.message);
    return 'failed';
  }
}
async function sendBookingNotifications(booking) {
  const service = SERVICE_DETAILS[booking.serviceId] || {name:booking.serviceId,price:null};
  const customer = booking.user;
  const safe = {
    name:escapeHtml(customer.name),
    email:escapeHtml(customer.email || 'Not provided'),
    phone:escapeHtml(customer.phone),
    bookingId:escapeHtml(booking.bookingId),
    service:escapeHtml(service.name),
    date:escapeHtml(booking.date.split('-').reverse().join('/')),
    time:escapeHtml(booking.time),
    price:escapeHtml(service.price == null ? 'To be confirmed' : '₹' + service.price),
    notes:escapeHtml(customer.notes || 'None')
  };

  let customerStatus = 'not_requested';
  if (customer.email) {
    try {
      const template = require('fs').readFileSync(require('path').join(__dirname, 'email-templates.html'), 'utf8');
      const websiteUrl = escapeHtml(process.env.SALON_WEBSITE_URL || 'http://localhost:5500');
      const replacements = {
        '{{user.name}}':safe.name,
        '{{service.name}}':safe.service,
        '{{date}}':safe.date,
        '{{time}}':safe.time,
        '{{booking.id}}':safe.bookingId,
        '{{price}}':safe.price,
        '{{salon_url}}':websiteUrl
      };
      const customerHtml = Object.entries(replacements).reduce(
        (html, [token, value]) => html.split(token).join(value), template
      );
      customerStatus = await sendEmail({
        to:customer.email,
        subject:'Your BeautyBloom appointment is confirmed · ' + booking.bookingId,
        html:customerHtml
      });
    } catch (error) {
      console.error('Could not render customer confirmation email:', error.message);
      customerStatus = 'failed';
    }
  }

  const adminHtml = '<div style="font-family:Arial,sans-serif;color:#302a2c;max-width:600px;margin:24px auto;padding:28px;background:#fbf7f2;border-radius:12px">' +
    '<div style="background:#4a2536;color:#fff;padding:22px;text-align:center;border-radius:8px"><h1 style="margin:0;font-weight:500">BeautyBloom</h1></div>' +
    '<h2 style="color:#4a2536;margin-top:28px">New appointment received</h2>' +
    '<p>A customer has successfully booked an appointment.</p>' +
    '<table style="width:100%;border-collapse:collapse;background:#fff;border-radius:8px">' +
    '<tr><td style="padding:10px">Booking reference</td><td style="padding:10px;font-weight:bold">' + safe.bookingId + '</td></tr>' +
    '<tr><td style="padding:10px">Customer</td><td style="padding:10px;font-weight:bold">' + safe.name + '</td></tr>' +
    '<tr><td style="padding:10px">Mobile</td><td style="padding:10px;font-weight:bold">' + safe.phone + '</td></tr>' +
    '<tr><td style="padding:10px">Email</td><td style="padding:10px;font-weight:bold">' + safe.email + '</td></tr>' +
    '<tr><td style="padding:10px">Service</td><td style="padding:10px;font-weight:bold">' + safe.service + '</td></tr>' +
    '<tr><td style="padding:10px">Date</td><td style="padding:10px;font-weight:bold">' + safe.date + '</td></tr>' +
    '<tr><td style="padding:10px">Time</td><td style="padding:10px;font-weight:bold">' + safe.time + '</td></tr>' +
    '<tr><td style="padding:10px">Price</td><td style="padding:10px;font-weight:bold">' + safe.price + '</td></tr>' +
    '<tr><td style="padding:10px">WhatsApp updates</td><td style="padding:10px;font-weight:bold">' + (booking.whatsappOptIn ? 'Opted in' : 'Not opted in') + '</td></tr>' +
    '<tr><td style="padding:10px">Special requests</td><td style="padding:10px;font-weight:bold">' + safe.notes + '</td></tr>' +
    '</table><p style="color:#756b70;margin-top:22px">This is an automatic notification from BeautyBloom.</p></div>';

  const adminStatus = process.env.ADMIN_NOTIFICATION_EMAIL
    ? await sendEmail({
        to:process.env.ADMIN_NOTIFICATION_EMAIL,
        subject:'New BeautyBloom booking · ' + booking.bookingId,
        html:adminHtml
      })
    : 'not_configured';

  return {customerEmail:customerStatus,adminEmail:adminStatus};
}

app.get('/api/health', (req, res) => res.json({ success:true, database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));

app.get('/api/availability', async (req, res) => {
  try {
    const { date } = req.query;
    if (!validDate(date) || date < todayInIndia()) return res.status(400).json({ error:'Please provide a valid future date.' });
    if (new Date(date + 'T00:00:00.000Z').getUTCDay() === 1) return res.status(400).json({ error:'The salon is closed on Mondays.' });
    const rows = await SlotCapacity.find({ date }).select('time bookedCount -_id').lean();
    const counts = new Map(rows.map(row => [row.time, row.bookedCount]));
    res.json({ date, capacityPerSlot:SLOT_CAPACITY, slots:TIMES.map(time => {
      const bookedCount = counts.get(time) || 0;
      const isPast = date === todayInIndia() && slotMinutes(time) <= currentIndiaMinutes();
      return { time, bookedCount, remaining:isPast ? 0 : Math.max(0, SLOT_CAPACITY-bookedCount) };
    })});
  } catch (error) {
    console.error('Availability error:', error);
    res.status(500).json({ error:'Unable to check availability right now.' });
  }
});

app.post('/api/bookings', async (req, res) => {
  const validationError = validate(req.body);
  if (validationError) return res.status(400).json({ error:validationError });
  const { serviceId, date, time, user } = req.body;
  const phone = normalizePhone(user.phone);
  let reserved = false;

  try {
    // Reserve a capacity unit atomically before creating the booking.
    const updated = await SlotCapacity.findOneAndUpdate(
      { date, time, bookedCount: { $lt:SLOT_CAPACITY } },
      { $inc: { bookedCount:1 } },
      { new:true }
    );
    if (updated) {
      reserved = true;
    } else {
      try {
        await SlotCapacity.create({ date, time, bookedCount:1 });
        reserved = true;
      } catch (error) {
        if (error.code === 11000) {
          // Another request created this slot counter first; retry the atomic increment.
          const retry = await SlotCapacity.findOneAndUpdate(
            { date, time, bookedCount: { $lt:SLOT_CAPACITY } },
            { $inc: { bookedCount:1 } },
            { new:true }
          );
          if (!retry) return res.status(409).json({ error:'This time slot is full. Please choose another time.' });
          reserved = true;
        } else {
          throw error;
        }
      }
    }

    const bookingId = 'BB-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const booking = await Booking.create({
      bookingId, serviceId:serviceId.trim(), date, time,
      user: { name:user.name.trim(), email:user.email ? String(user.email).trim().toLowerCase() : '', phone, notes:user.notes ? String(user.notes).trim() : '' },
      whatsappOptIn: req.body.whatsappOptIn === true,
      status:'confirmed'
    });
    const emailDelivery = await sendBookingNotifications(booking);
    return res.status(201).json({
      success:true, bookingId:booking.bookingId, message:'Booking saved successfully.',
      emailDelivery
    });
  } catch (error) {
    if (reserved) {
      await SlotCapacity.updateOne({ date, time, bookedCount: { $gt:0 } }, { $inc:{ bookedCount:-1 } }).catch(() => {});
    }
    console.error('Booking save failed:', error);
    return res.status(500).json({ error:'Unable to save your booking. Please try again.' });
  }
});


// Admin authentication uses a signed, HttpOnly cookie. Set all ADMIN_* values in .env.
const ADMIN_COOKIE = 'beautybloom_admin';
const ADMIN_SESSION_HOURS = 8;
const loginAttempts = new Map();

function safeEqualText(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}
function signAdminSession(username) {
  const payload = Buffer.from(JSON.stringify({
    sub: username,
    exp: Date.now() + ADMIN_SESSION_HOURS * 60 * 60 * 1000
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(payload).digest('base64url');
  return payload + '.' + signature;
}
function verifyAdminSession(token) {
  if (!token || !process.env.ADMIN_SESSION_SECRET) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(parts[0]).digest();
  let actual;
  try { actual = Buffer.from(parts[1], 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!payload.sub || payload.sub !== process.env.ADMIN_USERNAME || payload.exp < Date.now()) return null;
    return payload;
  } catch { return null; }
}
function adminAuth(req, res, next) {
  const cookie = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(ADMIN_COOKIE + '='));
  const token = cookie ? decodeURIComponent(cookie.slice(ADMIN_COOKIE.length + 1)) : '';
  if (!verifyAdminSession(token)) return res.status(401).json({ error:'Admin login required.' });
  next();
}

app.post('/api/admin/login', (req, res) => {
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const attempt = loginAttempts.get(key) || { count:0, blockedUntil:0 };
  if (attempt.blockedUntil > Date.now()) return res.status(429).json({ error:'Too many login attempts. Try again later.' });
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) {
    return res.status(503).json({ error:'Admin credentials are not configured on the server.' });
  }
  const valid = safeEqualText(username, process.env.ADMIN_USERNAME) && safeEqualText(password, process.env.ADMIN_PASSWORD);
  if (!valid) {
    attempt.count += 1;
    if (attempt.count >= 5) { attempt.count = 0; attempt.blockedUntil = Date.now() + 15 * 60 * 1000; }
    loginAttempts.set(key, attempt);
    return res.status(401).json({ error:'Invalid username or password.' });
  }
  loginAttempts.delete(key);
  const token = signAdminSession(process.env.ADMIN_USERNAME);
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly:true,
    secure:process.env.NODE_ENV === 'production',
    sameSite:'strict',
    path:'/',
    maxAge:ADMIN_SESSION_HOURS * 60 * 60 * 1000
  });
  return res.json({ success:true, username:process.env.ADMIN_USERNAME });
});

app.post('/api/admin/logout', (req, res) => {
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly:true,
    secure:process.env.NODE_ENV === 'production',
    sameSite:'strict',
    path:'/'
  });
  res.json({ success:true });
});

app.get('/api/admin/session', adminAuth, (req, res) => {
  res.json({ authenticated:true, username:process.env.ADMIN_USERNAME });
});

app.get('/api/admin/stats', adminAuth, async (req, res) => {
  try {
    const today = todayInIndia();
    const [total, todayCount, upcoming, cancelled] = await Promise.all([
      Booking.countDocuments({ status:'confirmed' }),
      Booking.countDocuments({ date:today, status:'confirmed' }),
      Booking.countDocuments({ date:{ $gt:today }, status:'confirmed' }),
      Booking.countDocuments({ status:'cancelled' })
    ]);
    res.json({ total, today:todayCount, upcoming, cancelled });
  } catch (error) {
    console.error('Admin stats error:', error);
    res.status(500).json({ error:'Unable to load dashboard statistics.' });
  }
});

app.get('/api/admin/bookings', adminAuth, async (req, res) => {
  try {
    const filter = {};
    if (typeof req.query.date === 'string' && validDate(req.query.date)) filter.date = req.query.date;
    if (['confirmed','cancelled'].includes(req.query.status)) filter.status = req.query.status;
    const bookings = await Booking.find(filter).sort({ date:1, time:1, createdAt:-1 }).limit(250).lean();
    res.json({ bookings });
  } catch (error) {
    console.error('Admin bookings error:', error);
    res.status(500).json({ error:'Unable to load bookings.' });
  }
});

app.patch('/api/admin/bookings/:bookingId/cancel', adminAuth, async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let updated;
    await session.withTransaction(async () => {
      updated = await Booking.findOneAndUpdate(
        { bookingId:req.params.bookingId, status:'confirmed' },
        { $set:{ status:'cancelled' } },
        { new:true, session }
      );
      if (!updated) {
        const exists = await Booking.exists({ bookingId:req.params.bookingId }).session(session);
        const error = new Error(exists ? 'This booking is already cancelled.' : 'Booking not found.');
        error.statusCode = exists ? 409 : 404;
        throw error;
      }
      const slot = await SlotCapacity.findOneAndUpdate(
        { date:updated.date, time:updated.time, bookedCount:{ $gt:0 } },
        { $inc:{ bookedCount:-1 } },
        { new:true, session }
      );
      if (!slot) throw new Error('Slot capacity record is missing; cancellation was rolled back.');
    });
    res.json({ success:true, bookingId:updated.bookingId, status:updated.status });
  } catch (error) {
    console.error('Admin cancellation error:', error);
    res.status(error.statusCode || 500).json({ error:error.statusCode ? error.message : 'Unable to cancel booking.' });
  } finally {
    await session.endSession();
  }
});

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is missing. Create a .env file from .env.example.');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS:10000 });
    await Promise.all([Booking.init(), SlotCapacity.init()]);
    console.log('Connected to MongoDB and verified indexes.');
    app.listen(PORT, () => console.log(`BeautyBloom API running on port ${PORT}`));
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  }
}
start();
