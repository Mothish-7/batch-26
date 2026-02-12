document.addEventListener('DOMContentLoaded', function() {
    const background = document.getElementById('background');
    let scale = 1;
    let lastTime = 0;
    let scaleDirection = 1; // 1 for zoom in, -1 for zoom out
    const scaleSpeed = 0.00002; // Slower for smoother effect
    const minScale = 1;
    const maxScale = 1.08; // Subtle zoom effect
    let animationId = null;
    let isAnimating = true;
    
    // Smooth continuous zoom function
    function smoothZoom(timestamp) {
        if (!lastTime) lastTime = timestamp;
        const deltaTime = Math.min(timestamp - lastTime, 32); // Cap at 32ms for consistency
        
        // Calculate scale with smooth direction changes
        scale += scaleDirection * scaleSpeed * deltaTime;
        
        // Reverse direction at boundaries
        if (scale >= maxScale) {
            scale = maxScale;
            scaleDirection = -1;
        } else if (scale <= minScale) {
            scale = minScale;
            scaleDirection = 1;
        }
        
        // Apply transform with smooth transition
        background.style.transform = `scale(${scale})`;
        lastTime = timestamp;
        
        // Continue animation
        if (isAnimating) {
            animationId = requestAnimationFrame(smoothZoom);
        }
    }
    
    // Start the smooth zoom animation
    function startZoomAnimation() {
        if (animationId) {
            cancelAnimationFrame(animationId);
        }
        lastTime = 0;
        scale = 1;
        scaleDirection = 1;
        isAnimating = true;
        
        // Ensure background is properly positioned
        background.style.position = 'fixed';
        background.style.top = '0';
        background.style.left = '0';
        background.style.width = '100%';
        background.style.height = '100%';
        
        animationId = requestAnimationFrame(smoothZoom);
    }
    
    // Initialize
    startZoomAnimation();
    
    // Handle visibility change for performance
    document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
            isAnimating = false;
            if (animationId) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }
        } else {
            isAnimating = true;
            startZoomAnimation();
        }
    });
    
    // Performance optimization for smoother animation
    background.style.willChange = 'transform';
    background.style.transform = 'translateZ(0)';
    background.style.backfaceVisibility = 'hidden';
    
    // Add interactive hover effects to role cards
    const roleCards = document.querySelectorAll('.role-card');
    roleCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transition = 'all 0.3s ease';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transition = 'all 0.3s ease';
        });
    });
    
    // Simple hover effect for buttons
    const buttons = document.querySelectorAll('.cta-button');
    buttons.forEach(button => {
        button.addEventListener('mouseenter', function() {
            this.style.transition = 'all 0.3s cubic-bezier(0.22, 0.61, 0.36, 1)';
        });
        
        button.addEventListener('mouseleave', function() {
            this.style.transition = 'all 0.3s cubic-bezier(0.22, 0.61, 0.36, 1)';
        });
        
        // Simple click effect
        button.addEventListener('mousedown', function() {
            this.style.transform = 'translateY(-1px) scale(0.98)';
        });
        
        button.addEventListener('mouseup', function() {
            this.style.transform = 'translateY(-3px)';
        });
    });
    
    // Initialize footer animation
    const footer = document.querySelector('.professional-footer');
    if (footer) {
        // Trigger footer animation when scrolling into view
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                }
            });
        }, { threshold: 0.1 });
        
        observer.observe(footer);
    }
    
    // Prevent animation on mobile for better performance
    if ('ontouchstart' in window || navigator.maxTouchPoints) {
        // Reduce animation intensity on mobile
        scaleSpeed = 0.00001;
        maxScale = 1.05;
        
        // Ensure smooth scrolling
        document.documentElement.style.scrollBehavior = 'smooth';
    }
    
    // Window resize handler to maintain background
    window.addEventListener('resize', function() {
        // Reset background properties
        background.style.width = '100%';
        background.style.height = '100%';
    });
    
    // Clean up on page unload
    window.addEventListener('beforeunload', function() {
        if (animationId) {
            cancelAnimationFrame(animationId);
        }
    });
});