let count = 0;
function addToCart(id) {
  count++;
  document.getElementById('cart-count').textContent = count;
  document.getElementById('cart-items').textContent = count + ' items';
}
function fav(el) { el.classList.toggle('on'); }
function toggleMenu() {
  const nav = document.getElementById('nav');
  nav.style.display = nav.style.display === 'none' ? 'block' : 'none';
}
function openCart() { document.getElementById('cart').style.display = 'block'; }
function closeCart() { document.getElementById('cart').style.display = 'none'; }

const slides = document.querySelectorAll('.slide');
let current = 0;
setInterval(() => {
  slides[current].classList.remove('active');
  current = (current + 1) % slides.length;
  slides[current].classList.add('active');
}, 3000);

let dragged;
document.querySelectorAll('#sortable li').forEach((li) => {
  li.addEventListener('dragstart', () => (dragged = li));
  li.addEventListener('dragover', (e) => e.preventDefault());
  li.addEventListener('drop', () => li.before(dragged));
});
