require('dotenv').config(); // Load environment variables from .env file

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');
const querystring = require('querystring');
const nodemailer = require('nodemailer');

const PORT = process.env.PORT || 3000;
const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;

// ============ LOGGING UTILITY ============
const logger = {
    info: (message, data) => {
        console.log(`[INFO] ${new Date().toISOString()} - ${message}`, data || '');
    },
    error: (message, error) => {
        console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, error || '');
    },
    warn: (message) => {
        console.warn(`[WARN] ${new Date().toISOString()} - ${message}`);
    }
};

// ============ SMS CONFIGURATION (TEXTBELT - FREE) ============
const SMS_ENABLED = process.env.TEXTBELT_API_KEY !== undefined;
if (SMS_ENABLED) {
    logger.info('✅ SMS notifications enabled (using TextBelt FREE service)');
} else {
    logger.warn('⚠️ SMS disabled - Optional: Set TEXTBELT_API_KEY in .env to enable SMS (Free API available)');
}

// Simple SMS sending function using TextBelt (FREE)
function sendSMS(phoneNumber, message) {
    if (!SMS_ENABLED) return;
    
    const payload = querystring.stringify({
        phone: phoneNumber,
        message: message,
        key: 'textbelt'  // Free tier uses default key
    });

    const options = {
        hostname: 'textbelt.com',
        port: 443,
        path: '/api/sendtext',
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': Buffer.byteLength(payload)
        }
    };

    const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            try {
                const response = JSON.parse(data);
                if (response.success) {
                    logger.info(`SMS sent to ${phoneNumber}`);
                } else {
                    logger.warn(`SMS send status: ${response.message}`);
                }
            } catch (e) {
                logger.error('Failed to parse SMS response', e);
            }
        });
    });

    req.on('error', (err) => {
        logger.error(`Failed to send SMS to ${phoneNumber}`, err);
    });

    req.write(payload);
    req.end();
}

// ============ EMAIL CONFIGURATION ============
let transporter = null;
if (EMAIL_USER && EMAIL_PASS) {
    transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: EMAIL_USER, pass: EMAIL_PASS }
    });
    logger.info('Email transporter configured successfully');
} else {
    logger.warn('Email notifications disabled: EMAIL_USER and EMAIL_PASS not configured');
}

// ============ SECURITY & VALIDATION ============
function setSecurityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Content-Security-Policy', "default-src 'self' https: data:; script-src 'self' https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com; font-src 'self' https://cdnjs.cloudflare.com data:; img-src 'self' data: https://source.unsplash.com https://images.unsplash.com; connect-src 'self' http://localhost:3000 http://127.0.0.1:3000; frame-src https://www.google.com;");
}

function sanitizeInput(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/[<>"'`]/g, '').trim();
}

function isValidEmail(email) {
    return typeof email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function isValidDate(dateStr) {
    const date = new Date(dateStr);
    return date instanceof Date && !isNaN(date);
}

function parseRequestBody(req, callback) {
    let body = '';
    req.on('data', chunk => {
        body += chunk.toString();
    });
    req.on('end', () => {
        const contentType = (req.headers['content-type'] || '').toLowerCase();
        if (contentType.includes('application/json')) {
            try {
                callback(null, JSON.parse(body));
            } catch (err) {
                callback(err);
            }
        } else {
            callback(null, querystring.parse(body));
        }
    });
}

// ============ FILE IO UTILITIES ============
function readJSONFile(filePath, defaultValue = []) {
    try {
        const data = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        logger.warn(`Could not read ${filePath}, using default value`);
        return defaultValue;
    }
}

function writeJSONFile(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
        logger.info(`Successfully saved to ${path.basename(filePath)}`);
        return true;
    } catch (err) {
        logger.error(`Failed to write ${filePath}`, err);
        return false;
    }
}

// ============ MIME TYPES ============
const mimeTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

// ============ SERVER CREATION ============
const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    setSecurityHeaders(res);

    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    logger.info(`${req.method} ${pathname}`);

    // ============ API ENDPOINTS ============

    // GET /api/bookings - Retrieve all bookings
    if (req.method === 'GET' && pathname === '/api/bookings') {
        const bookingsFile = path.join(__dirname, 'bookings.json');
        const bookings = readJSONFile(bookingsFile, []);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, total: bookings.length, bookings }));
        return;
    }

    // POST /book - Create booking
    if (req.method === 'POST' && pathname === '/book') {
        parseRequestBody(req, (err, bodyData) => {
            if (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Invalid request format.' }));
                return;
            }

            try {
                const formData = {
                    name: sanitizeInput(bodyData.name || ''),
                    email: sanitizeInput(bodyData.email || ''),
                    phone: sanitizeInput(bodyData.phone || ''),
                    people: Math.max(1, Math.min(100, parseInt(bodyData.people, 10) || 1)),
                    date: sanitizeInput(bodyData.date || ''),
                    time: sanitizeInput(bodyData.time || ''),
                    duration: Math.max(1, Math.min(3, parseInt(bodyData.duration, 10) || 1)),
                    message: sanitizeInput(bodyData.message || ''),
                    gcashNumber: sanitizeInput(bodyData.gcashNumber || ''),
                    totalPrice: sanitizeInput(bodyData.totalPrice || '0')
                };

                // Comprehensive validation
                const validationErrors = [];
                if (!formData.name) validationErrors.push('Name is required');
                if (!isValidEmail(formData.email)) validationErrors.push('Valid email is required');
                if (!formData.date) validationErrors.push('Date is required');
                if (!isValidDate(formData.date)) validationErrors.push('Date must be valid');
                if (!formData.time) validationErrors.push('Time is required');
                if (!formData.gcashNumber) validationErrors.push('GCash number is required for payment');
                if (formData.gcashNumber && !/^09\d{9}$/.test(formData.gcashNumber)) validationErrors.push('Invalid GCash number format');

                if (validationErrors.length > 0) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: validationErrors.join('; ') }));
                    return;
                }

                const booking = {
                    ...formData,
                    timestamp: new Date().toISOString(),
                    id: Date.now(),
                    status: 'confirmed'
                };

                logger.info('New booking received', booking);

                const bookingsFile = path.join(__dirname, 'bookings.json');
                const bookings = readJSONFile(bookingsFile, []);
                bookings.push(booking);

                if (!writeJSONFile(bookingsFile, bookings)) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: 'Failed to save booking.' }));
                    return;
                }

                // Send email notifications if configured
                if (transporter) {
                    // Professional HTML email to customer
                    const customerEmailHtml = `
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset="UTF-8">
                            <style>
                                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5; margin: 0; padding: 20px; }
                                .container { max-width: 600px; margin: 0 auto; background-color: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
                                .header { background: linear-gradient(135deg, #dc3545 0%, #bd2130 100%); color: white; padding: 30px; text-align: center; }
                                .header h1 { margin: 0; font-size: 28px; }
                                .header p { margin: 8px 0 0 0; opacity: 0.95; }
                                .content { padding: 30px; }
                                .booking-details { background-color: #f8f9fa; border-left: 4px solid #dc3545; padding: 20px; border-radius: 8px; margin: 20px 0; }
                                .detail-row { display: flex; justify-content: space-between; margin: 10px 0; font-size: 14px; }
                                .detail-label { font-weight: 600; color: #495057; }
                                .detail-value { color: #212529; }
                                .booking-id { background-color: #fff3cd; border: 1px solid #ffc107; padding: 12px; border-radius: 6px; margin: 20px 0; text-align: center; font-size: 13px; }
                                .booking-id strong { color: #856404; }
                                .footer { background-color: #f8f9fa; padding: 20px; text-align: center; font-size: 12px; color: #6c757d; border-top: 1px solid #e9ecef; }
                                .button { display: inline-block; background: linear-gradient(135deg, #dc3545 0%, #bd2130 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 10px 0; font-weight: 600; }
                                .status-badge { display: inline-block; background-color: #28a745; color: white; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 600; }
                            </style>
                        </head>
                        <body>
                            <div class="container">
                                <div class="header">
                                    <h1>🔥 Booking Confirmed!</h1>
                                    <p>Your Rage Room session is booked and ready</p>
                                </div>
                                <div class="content">
                                    <p>Hello <strong>${booking.name}</strong>,</p>
                                    <p>Thank you for booking with <strong>Ultimate Rage Room</strong>! Your booking has been successfully confirmed. Get ready to unleash your fury in our professional rage room environment.</p>
                                    
                                    <div class="booking-details">
                                        <h3 style="margin-top: 0; color: #212529;">📅 Session Details</h3>
                                        <div class="detail-row">
                                            <span class="detail-label">Booking ID:</span>
                                            <span class="detail-value">#${booking.id}</span>
                                        </div>
                                        <div class="detail-row">
                                            <span class="detail-label">Date:</span>
                                            <span class="detail-value">${new Date(booking.date).toLocaleDateString()}</span>
                                        </div>
                                        <div class="detail-row">
                                            <span class="detail-label">Time:</span>
                                            <span class="detail-value">${booking.time}</span>
                                        </div>
                                        <div class="detail-row">
                                            <span class="detail-label">Duration:</span>
                                            <span class="detail-value">${booking.duration} Hour${booking.duration > 1 ? 's' : ''}</span>
                                        </div>
                                        <div class="detail-row">
                                            <span class="detail-label">Number of People:</span>
                                            <span class="detail-value">${booking.people}</span>
                                        </div>
                                        <div class="detail-row" style="border-top: 2px solid #e9ecef; padding-top: 10px; margin-top: 10px; font-size: 16px;">
                                            <span class="detail-label">Total Amount:</span>
                                            <span class="detail-value" style="font-weight: 700; color: #dc3545;">₱${booking.totalPrice}</span>
                                        </div>
                                    </div>
                                    
                                    <div class="booking-id">
                                        <strong>Status:</strong> <span class="status-badge">✓ CONFIRMED</span> | Your session is locked in!
                                    </div>

                                    <div class="booking-details" style="background-color: #e7f4f1; border-left-color: #17a2b8;">
                                        <h3 style="margin-top: 0; color: #212529;">💳 Payment Details (GCash)</h3>
                                        <div class="detail-row">
                                            <span class="detail-label">Your GCash Number:</span>
                                            <span class="detail-value">${booking.gcashNumber}</span>
                                        </div>
                                        <div class="detail-row">
                                            <span class="detail-label">Payment Amount:</span>
                                            <span class="detail-value" style="font-weight: 700; color: #17a2b8;">₱${booking.totalPrice}</span>
                                        </div>
                                        <p style="font-size: 13px; color: #495057; margin: 10px 0 0 0;">Please prepare this payment method. We will contact you for payment collection after you confirm your attendance.</p>
                                    </div>
                                    
                                    <p style="color: #6c757d; font-size: 14px;"><strong>📞 Contact Information:</strong><br>If you need to reschedule or have any questions, contact us at +63 948 687 6808 or reply to this email.</p>
                                    
                                    <p style="text-align: center; margin-top: 30px;">
                                        <a href="http://localhost:3000" class="button">Visit Our Website</a>
                                    </p>
                                </div>
                                <div class="footer">
                                    <p style="margin: 0;">Ultimate Rage Room - Professional Stress Relief | All safety gear provided</p>
                                    <p style="margin: 5px 0 0 0;">© 2026 Ultimate Rage Room. All rights reserved.</p>
                                </div>
                            </div>
                        </body>
                        </html>
                    `;

                    // Send to customer
                    transporter.sendMail({
                        from: EMAIL_USER,
                        to: booking.email,
                        subject: `🔥 Booking Confirmation - Ultimate Rage Room #${booking.id}`,
                        html: customerEmailHtml
                    }, (error) => {
                        if (error) {
                            logger.error('Failed to send booking confirmation to customer', error);
                        } else {
                            logger.info(`Booking confirmation email sent to ${booking.email}`);
                        }
                    });

                    // Send to operator
                    const operatorEmailHtml = `
                        <h2>New Booking Received</h2>
                        <p><strong>Customer Name:</strong> ${booking.name}</p>
                        <p><strong>Email:</strong> ${booking.email}</p>
                        <p><strong>Phone:</strong> ${booking.phone}</p>
                        <p><strong>GCash Number:</strong> ${booking.gcashNumber}</p>
                        <p><strong>Date:</strong> ${booking.date}</p>
                        <p><strong>Time:</strong> ${booking.time}</p>
                        <p><strong>Duration:</strong> ${booking.duration} Hour(s)</p>
                        <p><strong>Number of People:</strong> ${booking.people}</p>
                        <p><strong>Total Price:</strong> ₱${booking.totalPrice}</p>
                        <p><strong>Special Requests:</strong> ${booking.message || 'None'}</p>
                        <p><strong>Booking ID:</strong> #${booking.id}</p>
                    `;
                    
                    transporter.sendMail({
                        from: EMAIL_USER,
                        to: EMAIL_USER,
                        subject: `📋 New Booking - ${booking.name}`,
                        html: operatorEmailHtml
                    }, (error) => {
                        if (error) {
                            logger.error('Failed to send booking notification to operator', error);
                        } else {
                            logger.info('Booking notification sent to operator');
                        }
                    });
                }

                // Send SMS notification (FREE via TextBelt)
                if (booking.phone) {
                    const phoneNumber = booking.phone.startsWith('+') ? booking.phone : `+63${booking.phone.replace(/^0/, '')}`;
                    const smsMessage = `🔥 Ultimate Rage Room Booking Confirmed!\n📅 ${new Date(booking.date).toLocaleDateString()} at ${booking.time}\n⏰ ${booking.duration}hr | 👥 ${booking.people} people\n💰 Total: ₱${booking.totalPrice}\n📌 Booking ID: #${booking.id}\n\nCall: +63 948 687 6808`;
                    
                    sendSMS(phoneNumber, smsMessage);
                }

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    success: true,
                    message: 'Booking confirmed! We will contact you shortly.',
                    booking: booking
                }));

            } catch (error) {
                logger.error('Booking processing error', error);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Server error processing booking.' }));
            }
        });
        return;
    }

    // POST /newsletter - VIP Paid Membership (₱15,000/year)
    if (req.method === 'POST' && pathname === '/newsletter') {
        parseRequestBody(req, (err, bodyData) => {
            if (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Invalid request format.' }));
                return;
            }

            const email = sanitizeInput(bodyData.email || '');
            const refNumber = sanitizeInput(bodyData.refNumber || 'N/A');
            const paymentConfirmed = bodyData.paymentConfirmed === 'true' || bodyData.paymentConfirmed === true;

            if (!isValidEmail(email)) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Valid email address required.' }));
                return;
            }

            if (!paymentConfirmed) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Payment confirmation is required to complete VIP signup.' }));
                return;
            }

            logger.info(`VIP Membership signup - ${email} | GCash Ref: ${refNumber}`);

            const vipMembersFile = path.join(__dirname, 'vip_members.json');
            const vipMembers = readJSONFile(vipMembersFile, []);

            const existingMember = vipMembers.find(m => m.email === email);
            if (existingMember && existingMember.status === 'active') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, message: 'You are already a VIP member!' }));
                return;
            }

            const vipMember = {
                id: Date.now(),
                email: email,
                refNumber: refNumber,
                membershipAmount: 15000,
                currency: 'PHP',
                membershipType: 'annual',
                enrollmentDate: new Date().toISOString(),
                expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                paymentStatus: 'pending_verification',
                status: 'active'
            };

            vipMembers.push(vipMember);
            if (!writeJSONFile(vipMembersFile, vipMembers)) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Failed to complete VIP signup.' }));
                return;
            }

            if (transporter) {
                // VIP Welcome Email to subscriber
                const vipEmailHtml = `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset=\"UTF-8\">
                        <style>
                            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5; margin: 0; padding: 20px; }
                            .container { max-width: 600px; margin: 0 auto; background-color: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
                            .header { background: linear-gradient(135deg, #ffc107 0%, #ff9800 100%); color: #333; padding: 30px; text-align: center; }
                            .header h1 { margin: 0; font-size: 28px; }
                            .vip-badge { display: inline-block; background-color: #dc3545; color: white; padding: 8px 16px; border-radius: 25px; font-size: 12px; font-weight: 700; margin-top: 10px; }
                            .content { padding: 30px; }
                            .benefits-section { background-color: #f8f9fa; border-left: 5px solid #ffc107; padding: 20px; border-radius: 8px; margin: 20px 0; }
                            .benefit-item { display: flex; align-items: center; margin: 12px 0; font-size: 14px; }
                            .benefit-icon { color: #ffc107; font-size: 18px; margin-right: 12px; }
                            .membership-info { background-color: #e8f4f8; border-left: 5px solid #28a745; padding: 15px; border-radius: 8px; margin: 20px 0; font-size: 13px; }
                            .footer { background-color: #f8f9fa; padding: 20px; text-align: center; font-size: 12px; color: #6c757d; border-top: 1px solid #e9ecef; }
                            .button { display: inline-block; background: linear-gradient(135deg, #ffc107 0%, #ff9800 100%); color: #333; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 10px 0; font-weight: 600; }
                        </style>
                    </head>
                    <body>
                        <div class=\"container\">
                            <div class=\"header\">
                                <h1>🌟 Welcome to VIP!</h1>
                                <p style=\"margin: 10px 0 0 0;\">Your premium rage room membership is active</p>
                                <div class=\"vip-badge\">✓ VIP MEMBER - ₱15,000/YEAR</div>
                            </div>
                            <div class=\"content\">
                                <p>Hello <strong>${email}</strong>,</p>
                                <p>Thank you for upgrading to our <strong>Ultimate Rage Room VIP Membership</strong>! Your payment has been received and is being verified. You now have access to exclusive VIP benefits!</p>
                                
                                <div class=\"benefits-section\">
                                    <h3 style=\"margin-top: 0; color: #212529;\">✨ Your VIP Benefits</h3>
                                    <div class=\"benefit-item\">
                                        <span class=\"benefit-icon\">🎁</span>
                                        <span><strong>Exclusive Discounts</strong> - 20% off all rage room sessions</span>
                                    </div>
                                    <div class=\"benefit-item\">
                                        <span class=\"benefit-icon\">⏰</span>
                                        <span><strong>Priority Booking</strong> - Reserve slots 30 days in advance</span>
                                    </div>
                                    <div class=\"benefit-item\">
                                        <span class=\"benefit-icon\">🎉</span>
                                        <span><strong>Special Events</strong> - Invitations to exclusive VIP rage events</span>
                                    </div>
                                    <div class=\"benefit-item\">
                                        <span class=\"benefit-icon\">🎯</span>
                                        <span><strong>Free Upgrades</strong> - Complimentary room upgrades monthly</span>
                                    </div>
                                    <div class=\"benefit-item\">
                                        <span class=\"benefit-icon\">👥</span>
                                        <span><strong>VIP Support</strong> - Priority customer service hotline</span>
                                    </div>
                                </div>

                                <div class=\"membership-info\">
                                    <strong>📋 Membership Details:</strong><br>
                                    VIP Member ID: <strong>#${vipMember.id}</strong><br>
                                    Valid Until: <strong>${new Date(vipMember.expiryDate).toLocaleDateString()}</strong><br>
                                    GCash Ref: <strong>${refNumber}</strong>
                                </div>

                                <p style=\"color: #6c757d; font-size: 13px;\"><strong>⏳ What's Next?</strong><br>Your payment is being verified (usually within 24 hours). Once confirmed, you'll receive another email with your official VIP membership confirmation and exclusive welcome gift code!</p>

                                <p style=\"text-align: center; margin-top: 30px;\">
                                    <a href=\"http://localhost:3000\" class=\"button\">Visit Website & Book Now</a>
                                </p>
                            </div>
                            <div class=\"footer\">
                                <p style=\"margin: 0;\">Ultimate Rage Room - VIP Member Edition</p>
                                <p style=\"margin: 5px 0 0 0;\">© 2026 Ultimate Rage Room. Thank you for your support!</p>
                            </div>
                        </div>
                    </body>
                    </html>
                `;

                transporter.sendMail({
                    from: EMAIL_USER,
                    to: email,
                    subject: '🌟 Welcome to Ultimate Rage Room VIP Club - ₱15,000/Year',
                    html: vipEmailHtml
                }, (error) => {
                    if (error) {
                        logger.error('Failed to send VIP welcome email', error);
                    } else {
                        logger.info(`VIP welcome email sent to ${email}`);
                    }
                });

                // Notification to operator
                const operatorNotification = `
                    <h2>🌟 New VIP Member - Payment Received</h2>
                    <p><strong>Email:</strong> ${email}</p>
                    <p><strong>Amount:</strong> ₱15,000 (VIP Annual Membership)</p>
                    <p><strong>GCash Reference:</strong> ${refNumber || 'Not provided'}</p>
                    <p><strong>Enrollment Date:</strong> ${new Date(vipMember.enrollmentDate).toLocaleString()}</p>
                    <p><strong>Expiry Date:</strong> ${new Date(vipMember.expiryDate).toLocaleDateString()}</p>
                    <p><strong>Status:</strong> PENDING VERIFICATION - Verify payment and confirm within 24 hours</p>
                    <hr>
                    <p style=\"background: #fff3cd; padding: 10px; border-radius: 5px;\"><strong>Action Required:</strong> Verify GCash payment and update status to 'confirmed'</p>
                `;

                transporter.sendMail({
                    from: EMAIL_USER,
                    to: EMAIL_USER,
                    subject: `🌟 New VIP Member - ${email} - ₱15,000 Payment Received`,
                    html: operatorNotification
                }, (error) => {
                    if (error) {
                        logger.error('Failed to send operator notification', error);
                    } else {
                        logger.info('Operator notification sent for new VIP member');
                    }
                });
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                success: true,
                message: '✅ VIP signup successful! Check your email for confirmation. Payment verification in 24 hours.',
                vipMember: vipMember
            }));
        });
        return;
    }

    // ============ STATIC FILES ============
    let filePath = path.normalize(path.join(__dirname, pathname === '/' ? 'index.html' : pathname));
    if (!filePath.startsWith(__dirname)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: 'Not found.' }));
        return;
    }

    fs.access(filePath, fs.constants.F_OK, (err) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, message: 'File not found.' }));
            return;
        }

        const ext = path.extname(filePath);
        const mimeType = mimeTypes[ext] || 'text/plain';

        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: 'Server error.' }));
                return;
            }

            res.writeHead(200, { 'Content-Type': mimeType });
            res.end(data);
        });
    });
});

// ============ SERVER STARTUP ============
server.listen(PORT, () => {
    logger.info(`🚀 ULTIMATE RAGE ROOM SERVER STARTED on http://localhost:${PORT}`);
    logger.info('📁 Bookings saved to: bookings.json');
    logger.info('📧 Email notifications: ' + (transporter ? 'ENABLED' : 'DISABLED'));
});
