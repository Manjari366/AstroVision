const globe = Globe()
    (document.getElementById('globeViz'))
    .width(window.innerWidth)
    .height(window.innerHeight)
    .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-night.jpg')
    .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
    .backgroundImageUrl('https://unpkg.com/three-globe/example/img/night-sky.png')
    .showGraticules(true)
    .showAtmosphere(true)
    .atmosphereColor('#4facfe')
    .atmosphereAltitude(0.15)
    .onGlobeClick(handleGlobeClick);

// Ensure globe resizes with window
window.addEventListener('resize', () => {
    globe.width(window.innerWidth).height(window.innerHeight);
});

// Auto-rotate
globe.controls().autoRotate = true;
globe.controls().autoRotateSpeed = 0.5;
globe.controls().enableDamping = true;

const toastContainer = document.getElementById('toast-container');

function handleGlobeClick({ lat, lng }) {
    window.location.href = `dashboard.html?lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}`;
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span style="font-size: 1.2rem;">✨</span> <span>${message}</span>`;
    
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}
