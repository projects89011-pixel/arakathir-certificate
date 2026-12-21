const $ = id => document.getElementById(id);

let db;

try {
    db = JSON.parse(
        localStorage.getItem('arakathir-demo-v1') ||
        '{"accounts":{},"certs":[]}'
    );
} catch {
    db = {
        accounts: {},
        certs: []
    };
}

let session = null;
let editing = null;

const save = () => {
    localStorage.setItem(
        'arakathir-demo-v1',
        JSON.stringify(db)
    );
};

const show = id => {
    for (const x of ['login', 'admin', 'student', 'preview']) {
        $(x).hidden = x !== id;
    }

    $('logout').hidden = !session;
};

const esc = s =>
    String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));

const fmt = s =>
    new Date(s + 'T00:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

const duration = c =>
    Math.round(
        (Date.parse(c.end) - Date.parse(c.start)) / 86400000
    ) + 1;

const reset = () => {
    $('issue').reset();
    editing = null;
    $('cancel').hidden = true;
};

$('loginForm').reset();

reset();

window.addEventListener('pageshow', () => {
    if (!session) {
        $('user').value = '';
        $('pass').value = '';
    }
});

const adminRoute = /(?:^|\/)admin(?:\/|$)/.test(
    location.pathname
);

function syncLogin() {
    $('adminLogin').hidden = !adminRoute;
    $('studentLookup').hidden = adminRoute;

    for (const id of ['user', 'pass']) {
        $(id).disabled = !adminRoute;
        $(id).required = adminRoute;
    }

    for (const id of ['emailLookup', 'idLookup']) {
        $(id).disabled = adminRoute;
    }

    $('loginTitle').textContent = adminRoute
        ? 'Administrator sign in'
        : 'Search your certificate by';

    $('loginIntro').textContent = adminRoute
        ? 'Sign in to manage issued credentials.'
        : 'Enter either of the details below to find your certificate.';

    $('welcomeTag').textContent = adminRoute
        ? 'ADMIN WORKSPACE'
        : 'CERTIFICATE VERIFICATION';

    $('submitLogin').textContent = adminRoute
        ? 'Sign in →'
        : 'Search certificate →';

    $('error').textContent = '';
}

syncLogin();

function allowed(c) {
    return session && (
        session.admin ||
        (
            session.id
                ? c.id === session.id
                : c.email.toLowerCase() === session.email
        )
    );
}

$('loginForm').onsubmit = e => {
    e.preventDefault();

    if (adminRoute) {
        if (
            $('user').value.trim().toLowerCase() !== 'admin' ||
            $('pass').value !== 'Araka@123'
        ) {
            $('error').textContent =
                'Invalid username or password.';

            return;
        }

        session = {
            admin: true
        };

        show('admin');

    } else {
        const email = $('emailLookup')
            .value
            .trim()
            .toLowerCase();

        const id = $('idLookup')
            .value
            .trim()
            .toUpperCase();

        if (!email && !id) {
            $('error').textContent =
                'Enter your registered email or certificate ID.';

            return;
        }

        if (email && id) {
            $('error').textContent =
                'Please enter only one search detail.';

            return;
        }

        session = id ? { id } : { email };

        if (!db.certs.some(allowed)) {
            session = null;

            $('error').textContent =
                'No matching certificates found. Check your email or certificate ID.';

            return;
        }

        show('student');
    }

    $('loginForm').reset();

    syncLogin();

    render();
};

$('logout').onclick = () => {
    session = null;

    reset();

    $('loginForm').reset();

    syncLogin();

    show('login');
};

$('issue').onsubmit = e => {
    e.preventDefault();

    if (!session?.admin) {
        return;
    }

    const c = Object.fromEntries(
        new FormData(e.target)
    );

    c.email = c.email.trim().toLowerCase();

    if (c.end < c.start) {
        $('notice').textContent =
            'End date must not precede start date.';

        return;
    }

    if (
        !Object.hasOwn(db.accounts, c.email) &&
        !c.password
    ) {
        Object.defineProperty(db.accounts, c.email, {
            value: '',
            writable: true,
            enumerable: true,
            configurable: true
        });
    }

    if (c.password) {
        Object.defineProperty(db.accounts, c.email, {
            value: c.password,
            writable: true,
            enumerable: true,
            configurable: true
        });
    }

    delete c.password;

    c.id = editing || 'ARK-' + (
        crypto.randomUUID
            ? crypto.randomUUID().slice(0, 12)
            : Date.now().toString(36) +
              Math.random().toString(36).slice(2, 7)
    ).toUpperCase();

    if (editing) {
        db.certs = db.certs.map(x =>
            x.id === editing ? c : x
        );
    } else {
        db.certs.push(c);
    }

    save();

    reset();

    $('notice').textContent = 'Saved: ' + c.id;

    render();

    preview(c.id);
};

$('cancel').onclick = reset;

$('search').oninput = render;

function render() {
    if (!session) {
        return;
    }

    const root = session.admin
        ? $('records')
        : $('mine');

    root.replaceChildren();

    if (session.admin) {
        $('stats').innerHTML = `
            <div>
                <b>${db.certs.length}</b>
                Issued credentials
            </div>

            <div>
                <b>${Object.keys(db.accounts).length}</b>
                Student accounts
            </div>

            <div>
                <b>${new Set(db.certs.map(c => c.title)).size}</b>
                Credential types
            </div>
        `;
    }

    const q = $('search').value.toLowerCase();

    const rows = db.certs.filter(c =>
        session.admin
            ? [c.name, c.email, c.id, c.title].some(
                v => v.toLowerCase().includes(q)
            )
            : allowed(c)
    );

    if (!rows.length) {
        root.textContent = 'No certificates found.';
    }

    for (const c of rows) {
        const el = document.createElement('div');

        el.className = 'record';

        el.innerHTML = `
            <span class="tag">
                ${esc(c.title)}
            </span>

            <h2>${esc(c.name)}</h2>

            <p>
                ${esc(c.role)} · ${esc(c.college)}
            </p>

            <p>
                ${esc(c.id)} · ${fmt(c.issued)}
            </p>
        `;

        const add = (label, fn, cls) => {
            const b = document.createElement('button');

            b.textContent = label;
            b.onclick = fn;

            if (cls) {
                b.className = cls;
            }

            el.append(b);
        };

        add(
            'View / Download',
            () => preview(c.id),
            'primary'
        );

        if (session.admin) {
            add('Edit', () => {
                reset();

                editing = c.id;

                for (const [k, v] of Object.entries(c)) {
                    if ($('issue').elements.namedItem(k)) {
                        $('issue').elements.namedItem(k).value = v;
                    }
                }

                $('cancel').hidden = false;

                window.scrollTo(0, 0);
            });

            add('Delete', () => {
                if (confirm('Delete this certificate?')) {
                    db.certs = db.certs.filter(
                        x => x.id !== c.id
                    );

                    save();

                    render();
                }
            }, 'danger');
        }

        root.append(el);
    }
}

function preview(id) {
    const c = db.certs.find(x => x.id === id);

    if (!c || !allowed(c)) {
        return;
    }

    const wording = {
        'Certificate of Internship':
            'has successfully completed an internship in',

        'Certificate of Completion':
            'has successfully completed the programme',

        'Certificate of Achievement':
            'is recognized for achievement in',

        'Certificate of Participation':
            'has participated in',

        'Certificate of Training':
            'has successfully completed training in'

    }[c.title] || 'is recognized for';

    $('certificate').innerHTML = `
        <img
            class="cert-logo"
            src="${adminRoute ? '../' : ''}logo.webp"
            alt="Arakathir"
        >

        <div class="issuer">
            ARAKATHIR
        </div>

        <div class="cert-type">
            ${esc(c.title)}
        </div>

        <p class="cert-copy">
            This certificate is proudly presented to
        </p>

        <div class="cert-name">
            ${esc(c.name)}
        </div>

        <p class="cert-copy">
            ${esc(c.college)}
            ${c.department ? ' · ' + esc(c.department) : ''}
            ${c.registration ? ' · ID: ' + esc(c.registration) : ''}
        </p>

        <p class="cert-copy">
            ${wording}
            <strong>${esc(c.role)}</strong>
        </p>

        <p class="cert-copy">
            ${fmt(c.start)} – ${fmt(c.end)}
            · ${duration(c)} calendar days
        </p>

        ${
            c.grade
                ? `<p class="cert-copy">
                       Distinction: ${esc(c.grade)}
                   </p>`
                : ''
        }

        ${
            c.note
                ? `<p class="cert-copy">
                       ${esc(c.note)}
                   </p>`
                : ''
        }

        <div class="cert-bottom">

            <div>
                Credential ID: ${esc(c.id)}
                <br>
                Issued on: ${fmt(c.issued)}
            </div>

            <div class="medal" aria-hidden="true">
                ✦
            </div>

            <div class="sig">
                <strong>${esc(c.signatory)}</strong>
                <br>
                ${esc(c.designation || 'Authorized signatory')}
                <br>
                ARAKATHIR
            </div>

        </div>
    `;

    show('preview');

    window.scrollTo(0, 0);
}

$('back').onclick = () => {
    show(session.admin ? 'admin' : 'student');

    render();
};

$('print').onclick = () => window.print();