// EDIT THESE VALUES
const CONFIG = {
  url: 'https://efopaobyruwcmkcrqjon.supabase.co',
  key: 'sb_publishable_R_j7lQYfxHORwfiORqueyg_ykglRg4Q',   // never the service_role / secret key
  whatsapp: '',               // 91 + shop number
  phone: '',
  address: 'D-11 d-block hastal vihar uttam nagar new Delhi 110059 holy chowk park puja public school road shiv shakti property back side shop',
  hours: '10:00 AM to 9:00 PM'
};
const db = supabase.createClient(CONFIG.url, CONFIG.key);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr = n => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(n);
const STOCK = {in_stock:'Available', limited:'Limited stock', out_of_stock:'Out of stock'};
const APPROVED = 'Your enquiry has been approved by G.G Accessories. Please contact the shop for further details and collection information.';
const waLink = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;

if ($('#grid')) {
  let products = [], category = 'All';
  document.querySelectorAll('.wa').forEach(a => a.href = waLink(CONFIG.whatsapp, 'Hello G.G Accessories, I have a question.'));
  if (!CONFIG.whatsapp) document.querySelectorAll('.wa').forEach(a => a.hidden = true);
  $('#address').textContent = CONFIG.address;
  $('#hours').textContent = CONFIG.hours;
  $('#tel').textContent = CONFIG.phone;
  $('#tel').href = 'tel:' + CONFIG.phone.replace(/\s/g, '');
  $('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('#nav').classList.toggle('open'));
  $('#nav').onclick = () => { $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', false); };

  function render() {
    const cats = ['All', ...new Set(products.map(p => p.category))];
    $('#chips').innerHTML = cats.map(c => `<button class="${c === category ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
    const list = products.filter(p => category === 'All' || p.category === category);
    $('#grid').innerHTML = list.map(p => `<article class="card">
      ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">` : '<div class="noimg">No photo yet</div>'}
      <div class="body"><h3>${esc(p.name)}</h3><span class="price">${inr(p.price)}</span><p>${esc(p.description)}</p>
      <span class="${esc(p.availability)}">${STOCK[p.availability]}</span>
      <button class="btn" data-id="${p.id}" ${p.availability === 'out_of_stock' ? 'disabled' : ''}>Enquire</button></div></article>`).join('') || '<p>No products listed yet. Please check back soon.</p>';
  }
  async function load() {
    const {data, error} = await db.from('products').select('*').order('created_at', {ascending:false});
    if (error) return $('#grid').textContent = 'Products could not be loaded. Please refresh or contact the shop.';
    products = data; render();
    $('#productSelect').innerHTML = '<option value="">Choose a product</option>' + products.filter(p => p.availability !== 'out_of_stock').map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  }
  $('#chips').onclick = e => { if (e.target.dataset.c) { category = e.target.dataset.c; render(); } };
  $('#grid').onclick = e => { const id = e.target.dataset.id; if (!id) return; $('#again').click(); $('#productSelect').value = id; $('#enquire').scrollIntoView(); };

  $('#enqForm').onsubmit = async e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), btn = form.querySelector('button'), msg = form.querySelector('.msg');
    if (f.get('name').trim().length < 2) return msg.textContent = 'Enter your name.';
    btn.disabled = true; msg.textContent = 'Sending…';
    const {data, error} = await db.rpc('submit_enquiry', {p_product:f.get('product'), p_name:f.get('name').trim(), p_phone:f.get('phone'), p_message:f.get('message').trim()});
    btn.disabled = false;
    if (error) return msg.textContent = 'Not sent: ' + error.message;
    msg.textContent = ''; form.reset(); form.hidden = true;
    $('#newCode').textContent = data; $('#confirm').hidden = false;
  };
  $('#again').onclick = () => { $('#confirm').hidden = true; $('#enqForm').hidden = false; };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#newCode').textContent); $('#copy').textContent = 'Copied'; } catch { $('#copy').textContent = 'Long-press the ID to copy'; } };

  $('#trackForm').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const {data, error} = await db.rpc('track_enquiry', {p_code:f.get('code').trim().toUpperCase(), p_phone:f.get('phone')});
    const r = data?.[0];
    $('#result').innerHTML = error ? '<p>Could not check right now. Try again.</p>' : !r ? '<p>No match. Check the ID and mobile number.</p>' :
      `<div class="panel"><h3>${esc(r.product_name)}</h3><p class="${esc(r.status)}">Status: ${esc(r.status)}</p>
      ${r.status === 'approved' ? `<p>${APPROVED}</p>` : ''}${r.admin_response ? `<p>Shop reply: ${esc(r.admin_response)}</p>` : ''}
      <a class="btn" ${CONFIG.whatsapp ? '' : 'hidden'} target="_blank" rel="noopener" href="${esc(waLink(CONFIG.whatsapp, 'Hello, my enquiry ID is ' + f.get('code').trim().toUpperCase()))}">WhatsApp the shop</a></div>`;
  };
  load();
}
