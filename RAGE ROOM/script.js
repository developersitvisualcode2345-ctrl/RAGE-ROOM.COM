// script.js for Ultimate Rage Room

document.addEventListener('DOMContentLoaded', function() {
    // Initialize AOS
    AOS.init({
        duration: 1000,
        once: true
    });

    // Smooth scrolling for navigation links
    const navLinks = document.querySelectorAll('.navbar-nav .nav-link');
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const targetId = this.getAttribute('href');
            const targetSection = document.querySelector(targetId);
            if (!targetSection) return;
            const offsetTop = targetSection.offsetTop - 70; // Account for fixed navbar
            window.scrollTo({
                top: offsetTop,
                behavior: 'smooth'
            });
        });
    });

    // Booking form handling
    const bookingForm = document.getElementById('bookingForm');
    const durationSelect = document.getElementById('duration');
    const peopleInput = document.getElementById('people');
    const totalPriceSpan = document.getElementById('totalPrice');
    const submitBtn = document.getElementById('submitBtn');

    // Function to calculate and update price
    function updatePrice() {
        const duration = Math.max(1, parseInt(durationSelect.value, 10) || 1);
        const people = Math.max(1, Math.min(100, parseInt(peopleInput.value, 10) || 1));
        
        const pricePerHour = 200;

        const total = pricePerHour * duration * people;
        totalPriceSpan.textContent = total;
    }

    // Initial price calculation
    updatePrice();
    initWelcomeAudio();

    const backendOrigin = (window.location.origin === 'http://localhost:3000' || window.location.origin === 'https://localhost:3000') ? '' : 'http://localhost:3000';

    function getPreferredVoice() {
        const voices = window.speechSynthesis.getVoices();
        if (!voices.length) return null;

        const preferredNames = [
            'Google US English',
            'Microsoft Zira Desktop - English (United States)',
            'Microsoft David Desktop - English (United States)',
            'Alex',
            'Samantha'
        ];

        for (const name of preferredNames) {
            const voice = voices.find(v => v.name === name);
            if (voice) return voice;
        }

        return voices.find(v => v.lang && v.lang.startsWith('en')) || voices[0];
    }

    function speakWelcome() {
        if (!('speechSynthesis' in window)) return;

        const text = 'Hello and welcome to Ultimate Rage Room! We are thrilled to have you here. Prepare for a happy, safe, and exciting session where you can smash away stress and leave feeling stronger than ever.';
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.05;
        utterance.pitch = 1.2;
        utterance.lang = 'en-US';

        const voice = getPreferredVoice();
        if (voice) {
            utterance.voice = voice;
        }

        try {
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
        } catch (error) {
            console.warn('Speech synthesis unavailable:', error);
        }
    }

    function initWelcomeAudio() {
        if (!('speechSynthesis' in window)) return;

        const trySpeak = () => {
            speakWelcome();
            document.body.removeEventListener('click', interactionHandler, true);
            document.body.removeEventListener('keydown', interactionHandler, true);
            document.body.removeEventListener('touchstart', interactionHandler, true);
        };

        const interactionHandler = () => {
            trySpeak();
        };

        document.body.addEventListener('click', interactionHandler, true);
        document.body.addEventListener('keydown', interactionHandler, true);
        document.body.addEventListener('touchstart', interactionHandler, true);

        const voices = window.speechSynthesis.getVoices();
        if (voices.length) {
            speakWelcome();
        } else {
            window.speechSynthesis.onvoiceschanged = () => {
                trySpeak();
            };
        }
    }

    // Update price on change
    durationSelect.addEventListener('change', updatePrice);
    peopleInput.addEventListener('input', updatePrice);

    const newsletterForm = document.getElementById('newsletterForm');
    const newsletterEmail = document.getElementById('newsletterEmail');
    const newsletterFeedback = document.getElementById('newsletterFeedback');

    // Payment Confirmation Handler
    const paymentConfirmForm = document.getElementById('paymentConfirmForm');
    if (paymentConfirmForm) {
        paymentConfirmForm.addEventListener('submit', function(e) {
            e.preventDefault();

            const paymentEmail = document.getElementById('paymentEmail').value.trim();
            const refNumber = document.getElementById('refNumber').value.trim();
            const paymentConfirmed = document.getElementById('paymentConfirm').checked;

            if (!paymentEmail || !paymentEmail.includes('@')) {
                alert('⚠️ Please enter a valid email address.');
                return;
            }

            if (!paymentConfirmed) {
                alert('⚠️ Please confirm that you have sent ₱15,000 via GCash.');
                return;
            }

            const submitBtn = paymentConfirmForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

            fetch(backendOrigin + '/newsletter', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email: paymentEmail,
                    refNumber: refNumber,
                    paymentConfirmed: true
                })
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    alert('✅ ' + data.message );
                    // Close the modal
                    const modal = bootstrap.Modal.getInstance(document.getElementById('paymentModal'));
                    if (modal) modal.hide();
                    // Reset forms
                    paymentConfirmForm.reset();
                    if (newsletterForm) newsletterForm.reset();
                } else {
                    alert('⚠️ ' + (data.message || 'Subscription failed. Please try again.'));
                }
            })
            .catch(error => {
                console.error('Payment error:', error);
                alert('⚠️ Unable to process VIP signup. Please try again.');
            })
            .finally(() => {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-check-circle"></i> Confirm VIP Membership';
            });
        });
    }

    if (newsletterForm) {
        newsletterForm.addEventListener('submit', function(e) {
            e.preventDefault();
            newsletterFeedback.textContent = '';
            newsletlerFeedback.classList.remove('show');

            const emailValue = newsletterEmail.value.trim();
            if (!emailValue || !emailValue.includes('@')) {
                newsletterFeedback.textContent = '⚠️ Please enter a valid email address.';
                newsletterFeedback.classList.add('show');
                return;
            }

            // Update the email in the payment form
            const paymentEmailInput = document.getElementById('paymentEmail');
            if (paymentEmailInput) {
                paymentEmailInput.value = emailValue;
            }

            // Clear feedback
            newsletterFeedback.textContent = '';
            newsletterFeedback.classList.remove('show');
        });
    }

    // Form submission
    bookingForm.addEventListener('submit', function(e) {
        e.preventDefault();
        
        // Collect form data
        const formData = {
            name: document.getElementById('name').value.trim(),
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim(),
            people: document.getElementById('people').value,
            date: document.getElementById('date').value,
            time: document.getElementById('time').value,
            duration: document.getElementById('duration').value,
            message: document.getElementById('message').value.trim(),
            gcashNumber: document.getElementById('gcashNumber').value.trim(),
            totalPrice: totalPriceSpan.textContent
        };

        // Client-side validation
        const errors = [];
        if (!formData.name) errors.push('Your name is required');
        if (!formData.email) errors.push('Your email is required');
        if (!isValidClientEmail(formData.email)) errors.push('Please enter a valid email address');
        if (!formData.date) errors.push('Please select a date');
        if (!formData.time) errors.push('Please select a time');
        if (!formData.gcashNumber) errors.push('GCash number is required for payment');
        if (formData.gcashNumber && !/^09\d{9}$/.test(formData.gcashNumber)) errors.push('GCash number must be in format: 09XXXXXXXXX');

        if (errors.length > 0) {
            alert('Please fix the following errors:\n• ' + errors.join('\n• '));
            return;
        }

        // Show loading state
        submitBtn.disabled = true;
        const originalHTML = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing Booking...';

        // Send bookingto server
        fetch(backendOrigin + '/book', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData)
        })
        .then(async response => {
            const data = await response.json().catch(() => ({ success: false, message: 'Invalid server response' }));
            if (!response.ok) {
                throw new Error(data.message || 'Booking failed');
            }
            return data;
        })
        .then(data => {
            if (data.success && data.booking) {
                // Show success modal with booking details
                showBookingConfirmationModal(data.booking);
                bookingForm.reset();
                updatePrice();
            } else {
                throw new Error(data.message || 'Booking could not be processed');
            }
        })
        .catch(error => {
            console.error('Booking error:', error);
            alert('⚠️ Booking Error:\n\n' + error.message + '\n\nPlease try again or contact us directly.');
        })
        .finally(() => {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHTML;
        });
    });

    // Add scroll effect to navbar
    window.addEventListener('scroll', function() {
        const navbar = document.querySelector('.navbar');
        if (window.scrollY > 50) {
            navbar.classList.add('navbar-scrolled');
        } else {
            navbar.classList.remove('navbar-scrolled');
        }
    });
});

// ============ VALIDATION FUNCTIONS ============
function isValidClientEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// ============ BOOKING MODAL ============
function showBookingConfirmationModal(booking) {
    const modalHTML = `
        <div class="modal fade" id="bookingConfirmModal" tabindex="-1" role="dialog" aria-labelledby="confirmLabel" aria-hidden="true">
            <div class="modal-dialog modal-lg" role="document">
                <div class="modal-content booking-receipt-modal">
                    <div class="modal-header booking-receipt-header">
                        <div class="receipt-header-content">
                            <h5 class="modal-title" id="confirmLabel">
                                <i class="fas fa-check-circle"></i> Booking Confirmed!
                            </h5>
                            <p class="receipt-subtitle">Your session is reserved</p>
                        </div>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                    <div class="modal-body booking-receipt-body">
                        <div class="receipt-success-message">
                            <i class="fas fa-check-circle"></i> Your booking has been successfully submitted!
                        </div>

                        <div class="receipt-section customer-section">
                            <h6 class="section-title"><i class="fas fa-user-circle"></i> Customer Information</h6>
                            <div class="receipt-grid-2">
                                <div class="receipt-field">
                                    <span class="field-label">Name</span>
                                    <span class="field-value">${escapeHtml(booking.name)}</span>
                                </div>
                                <div class="receipt-field">
                                    <span class="field-label">Email</span>
                                    <span class="field-value email-value">${escapeHtml(booking.email)}</span>
                                </div>
                                <div class="receipt-field">
                                    <span class="field-label">Phone</span>
                                    <span class="field-value">${booking.phone ? escapeHtml(booking.phone) : '<em class="text-muted">Not provided</em>'}</span>
                                </div>
                                <div class="receipt-field">
                                    <span class="field-label">Booking ID</span>
                                    <span class="field-value booking-id-value"><code>#${booking.id}</code></span>
                                </div>
                            </div>
                        </div>

                        <div class="receipt-section session-section">
                            <h6 class="section-title"><i class="fas fa-calendar-check"></i> Session Details</h6>
                            <div class="receipt-grid-4">
                                <div class="receipt-field-compact">
                                    <span class="field-label">Date</span>
                                    <span class="field-value">${booking.date}</span>
                                </div>
                                <div class="receipt-field-compact">
                                    <span class="field-label">Time</span>
                                    <span class="field-value">${booking.time}</span>
                                </div>
                                <div class="receipt-field-compact">
                                    <span class="field-label">Duration</span>
                                    <span class="field-value">${booking.duration} hour${booking.duration > 1 ? 's' : ''}</span>
                                </div>
                                <div class="receipt-field-compact">
                                    <span class="field-label">People</span>
                                    <span class="field-value">${booking.people}</span>
                                </div>
                            </div>
                        </div>

                        <div class="receipt-section pricing-section">
                            <h6 class="section-title"><i class="fas fa-money-bill-wave"></i> Pricing Summary</h6>
                            <div class="pricing-breakdown">
                                <div class="pricing-row">
                                    <span class="pricing-label">Base Rate (₱200/hour)</span>
                                    <span class="pricing-value">₱${200}</span>
                                </div>
                                <div class="pricing-row">
                                    <span class="pricing-label">Duration</span>
                                    <span class="pricing-value">× ${booking.duration} hour${booking.duration > 1 ? 's' : ''}</span>
                                </div>
                                <div class="pricing-row">
                                    <span class="pricing-label">Group Size</span>
                                    <span class="pricing-value">× ${booking.people} person${booking.people > 1 ? 's' : ''}</span>
                                </div>
                                <div class="pricing-divider"></div>
                                <div class="pricing-row total-row">
                                    <span class="pricing-label-total">Total Amount</span>
                                    <span class="pricing-total">₱${booking.totalPrice}</span>
                                </div>
                                <div class="status-badge-container">
                                    <span class="badge bg-success status-badge"><i class="fas fa-check"></i> ${booking.status.toUpperCase()}</span>
                                </div>
                            </div>
                        </div>

                        <div class="receipt-section info-section">
                            <div class="alert alert-info alert-custom" role="alert">
                                <i class="fas fa-info-circle"></i>
                                <div class="alert-text">
                                    <strong>What's Next?</strong>
                                    <p>We will contact you shortly to confirm your session details. A confirmation email has been sent to <strong>${escapeHtml(booking.email)}</strong></p>
                                </div>
                            </div>
                        </div>

                        <div class="receipt-section footer-section">
                            <p class="receipt-footer-text">
                                <i class="fas fa-shield-alt"></i> Your session includes complete safety gear and professional supervision.
                            </p>
                        </div>
                    </div>
                    <div class="modal-footer booking-receipt-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                        <button type="button" class="btn btn-danger" onclick="printBookingDetails(event)"><i class="fas fa-print"></i> Print Receipt</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Add modal to page if not exists
    if (!document.getElementById('bookingConfirmModal')) {
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    // Show modal using Bootstrap 5 API
    const modalElement = document.getElementById('bookingConfirmModal');
    const modal = new bootstrap.Modal(modalElement, { backdrop: 'static', keyboard: false });
    modal.show();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function printBookingDetails(event) {
    event.preventDefault();
    // Small delay to ensure modal is fully rendered
    setTimeout(() => {
        window.print();
    }, 100);
}

// ============ LIGHTBOX FUNCTIONS ============
function openLightbox(imagePath) {
    const lightbox = document.getElementById('galleryLightbox');
    const lightboxImage = document.getElementById('lightboxImage');
    lightboxImage.src = imagePath;
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeLightbox() {
    const lightbox = document.getElementById('galleryLightbox');
    lightbox.classList.remove('active');
    document.body.style.overflow = 'auto';
}

// Close lightbox when clicking outside the image
window.addEventListener('click', function(event) {
    const lightbox = document.getElementById('galleryLightbox');
    if (event.target === lightbox) {
        closeLightbox();
    }
});

// Close lightbox with Escape key
window.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
        closeLightbox();
    }
});
