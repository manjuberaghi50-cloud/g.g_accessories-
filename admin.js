let items = [], enquiries = [];
const form = $('#productForm'), note = form.querySelector('.msg');

async function showDashboard() {
  const {data: {session}} = await db.auth.getSession();
  let ok = false;
  if (session) ok = (await db.rpc('is_admin')).data === true;
  if (session && !ok) { await db.auth.signOut(); $('#loginForm .msg').textContent = 'This account is not an admin.'; }
  $('#dash').hidden = !ok; $('#logout').hidden = !ok; $('#loginView').hidden = ok;
  if (ok) refresh();
}
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const {error} = await db.auth.signInWithPassword({email:f.get('email'), password:f.get('password')});
  e.target.querySelector('.msg').textContent = error ? 'Login failed. Check email and password.' : '';
  if (!error) { e.target.reset(); showDashboard(); }
};
$('#logout').onclick = async () => { await db.auth.signOut(); location.reload(); };

async function refresh() {
  const [p, q] = await Promise.all([
    db.from('products').select('*').order('created_at', {ascending:false}),
    db.from('enquiries').select('*').order('created_at', {ascending:false}).limit(200)
  ]);
  if (p.error || q.error) return alert((p.error || q.error).message);
  items = p.data; enquiries = q.data;
  renderProducts(); renderEnquiries(); renderStats();
}
async function renderStats() {
  const count = async status => {
    let q = db.from('enquiries').select('*', {count:'exact', head:true});
    if (status) q = q.eq('status', status);
    return (await q).count ?? 0;
  };
  const [all, pending, approved] = await Promise.all([count(), count('pending'), count('approved')]);
  $('#stats').innerHTML = [['Products', items.length], ['Out of stock', items.filter(p => p.availability === 'out_of_stock').length], ['Enquiries', all], ['Pending', pending], ['Approved', approved]]
    .map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
}
function renderProducts() {
  $('#adminProducts').innerHTML = items.map(p => `<article class="card">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : ''}
    <div class="body"><h3>${esc(p.name)}</h3><span class="price">${inr(p.price)}</span><span class="${esc(p.availability)}">${STOCK[p.availability]}</span>
    <button class="btn" data-edit="${p.id}">Edit</button><button class="btn ghost" data-del="${p.id}">Remove</button></div></article>`).join('');
}
form.onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(form), id = f.get('id'), file = f.get('photo'), btn = form.querySelector('button');
  const row = {name:f.get('name').trim(), category:f.get('category').trim(), price:Number(f.get('price')), description:f.get('description').trim(), availability:f.get('availability')};
  if (row.name.length < 2 || !row.category || !(row.price >= 0)) return note.textContent = 'Check the name, category and price.';
  const types = {'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp'};
  if (file.size && (!types[file.type] || file.size > 2097152)) return note.textContent = 'Use a JPG, PNG or WebP under 2 MB.';
  btn.disabled = true; note.textContent = 'Saving…';
  const bucket = db.storage.from('product-images'), old = items.find(p => p.id === id)?.image_path;
  if (file.size) {
    const path = `${crypto.randomUUID()}.${types[file.type]}`;
    const up = await bucket.upload(path, file);
    if (up.error) { btn.disabled = false; return note.textContent = up.error.message; }
    row.image_path = path; row.image_url = bucket.getPublicUrl(path).data.publicUrl;
  }
  const {error} = id ? await db.from('products').update(row).eq('id', id).select().single() : await db.from('products').insert(row);
  btn.disabled = false;
  if (error) { if (row.image_path) await bucket.remove([row.image_path]); return note.textContent = error.message; }
  if (row.image_path && old) await bucket.remove([old]);
  form.reset(); note.textContent = 'Product saved.'; refresh();
};
form.onreset = () => { form.elements.id.value = ''; note.textContent = ''; };
$('#adminProducts').onclick = async e => {
  const {edit, del} = e.target.dataset, p = items.find(x => x.id === (edit || del));
  if (!p) return;
  if (edit) {
    form.reset();
    for (const k of ['id','name','category','price','description','availability']) form.elements[k].value = p[k];
    return form.scrollIntoView();
  }
  if (!confirm(`Remove "${p.name}"?`)) return;
  const {error} = await db.from('products').delete().eq('id', p.id);
  if (error) return alert(error.message);
  if (p.image_path) await db.storage.from('product-images').remove([p.image_path]);
  refresh();
};
function renderEnquiries() {
  const want = $('#filter').value;
  $('#enquiries').innerHTML = enquiries.filter(q => !want || q.status === want).map(q => {
    const text = `Enquiry ${q.code} (${q.product_name}): ` + (q.status === 'approved' ? APPROVED : `Status: ${q.status}.`) + (q.admin_response ? `\n${q.admin_response}` : '');
    return `<article class="card" data-id="${q.id}"><div class="body"><h3>${esc(q.code)}</h3><p>${esc(q.product_name)}</p>
    <p>${esc(q.customer_name)} · <a href="tel:+91${esc(q.phone)}">${esc(q.phone)}</a></p><p>${esc(q.message)}</p><small>${new Date(q.created_at).toLocaleString('en-IN')}</small>
    <label>Status<select>${['pending','approved','rejected','completed'].map(s => `<option ${s === q.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label>Response<textarea maxlength="500">${esc(q.admin_response)}</textarea></label>
    <button class="btn" data-act="approved">Approve</button><button class="btn ghost" data-act="rejected">Reject</button><button class="btn ghost" data-act="save">Save status and reply</button>
    ${q.status === 'pending' ? '' : `<a class="btn" target="_blank" rel="noopener" href="${esc(waLink('91' + q.phone, text))}">Open WhatsApp message</a><small>You still need to press Send in WhatsApp.</small>`}</div></article>`;
  }).join('') || '<p>No enquiries here yet.</p>';
}
$('#enquiries').onclick = async e => {
  const act = e.target.dataset.act;
  if (!act) return;
  const card = e.target.closest('[data-id]');
  const status = act === 'save' ? card.querySelector('select').value : act;
  const {error} = await db.from('enquiries').update({status, admin_response:card.querySelector('textarea').value.trim()}).eq('id', card.dataset.id).select().single();
  if (error) return alert(error.message);
  refresh();
};
$('#filter').onchange = renderEnquiries;
$('#refresh').onclick = refresh;
showDashboard();
