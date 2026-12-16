(()=>{
'use strict';

const $=s=>document.querySelector(s), repo='minniewang136/Minnie', folder='Personal/', apiRoot='https://api.github.com/repos/'+repo;
const repo = 'minniewang136/Minnie';
const folder = 'Personal/';
const apiRoot = 'https://api.github.com/repos/' + repo;

let token = '',
    branch = '',
    base = '',
    dirty = false,
    busy = false,
    editing = false,
    assets = new Map(),
    original = null,
    known = new Map();

const entry = document.createElement('button');
entry.id = 'edit-entry';
entry.textContent = 'EDIT';
entry.title = 'Administrator login';
document.body.append(entry);

const bar = document.createElement('div');
bar.id = 'editor-bar';
bar.hidden = true;
document.body.append(bar);

const status = document.createElement('div');
status.id = 'editor-status';
status.hidden = true;
status.setAttribute('role', 'status');
document.body.append(status);

const dialog = document.createElement('dialog');
dialog.id = 'editor-dialog';
document.body.append(dialog);

function say(s) {
    status.textContent = s;
    status.hidden = !s;
}

function snapshot() {
    return JSON.stringify({
        projects,
        featured,
        content,
        translations
    });
}

function mark() {
    dirty = true;
    syncBar();
    say('Draft changed · not published');
}

function setMode(on) {
    editing = on;
    window.portfolioEditing = on;
    document.body.classList.toggle('editing', on);
    syncBar();
}

function syncBar() {
    bar.hidden = !token;
    entry.hidden = !!token;
    bar.replaceChildren();

    if (!token) return;

    const buttons = [
        ['Edit', () => setMode(true)],
        ['Preview', () => setMode(false)],
        ['Open detail', () => location.hash = 'detail-' + portfolio.current.id],
        ['Add image', addImage],
        ['Projects', manage],
        ['Publish' + (dirty ? ' *' : ''), publish],
        ['Logout', logout]
    ];

    for (const [label, fn] of buttons) {
        const b = document.createElement('button');
        b.textContent = label;

        b.disabled =
            busy ||
            (label.startsWith('Publish') && !dirty) ||
            (!editing && ['Add image', 'Projects'].includes(label));

        b.onclick = fn;
        bar.append(b);
    }
}

function modal(title, fields, action, submit = 'Save') {
    dialog.replaceChildren();

    const form = document.createElement('form');
    const heading = document.createElement('strong');

    heading.textContent = title;
    form.append(heading);

    for (const f of fields) {
        const l = document.createElement('label');
        l.textContent = f.label;

        const el = document.createElement(
            f.type === 'textarea'
                ? 'textarea'
                : f.type === 'select'
                ? 'select'
                : 'input'
        );

        el.name = f.name;

        if (f.type === 'select') {
            for (const opt of f.options) {
                const o = document.createElement('option');
                o.value = opt.value;
                o.textContent = opt.label;
                el.append(o);
            }
        } else if (f.type !== 'textarea') {
            el.type = f.type || 'text';
        }

        if (f.type === 'file') {
            el.accept = f.accept || 'image/*';
        } else {
            el.value = f.value || '';
        }

        el.required = !!f.required;

        l.append(el);
        form.append(l);
    }

    const actions = document.createElement('div');
    actions.className = 'actions';

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.onclick = () => dialog.close();

    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = submit;

    actions.append(cancel, save);

    const error = document.createElement('p');
    error.style.color = '#a22';
    error.setAttribute('role', 'alert');

    form.append(error, actions);

    form.onsubmit = async e => {
        e.preventDefault();

        save.disabled = true;
        cancel.disabled = true;
        error.textContent = '';

        try {
            await action(new FormData(form));
            dialog.close();
        } catch (err) {
            error.textContent = err.message || String(err);
        } finally {
            save.disabled = false;
            cancel.disabled = false;
        }
    };

    dialog.append(form);

    if (!dialog.open) {
        dialog.showModal();
    }
}

async function api(path, method = 'GET', body) {
    let r;

    try {
        r = await fetch(apiRoot + path, {
            method,
            headers: {
                Authorization: 'Bearer ' + token,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                ...(body ? {
                    'Content-Type': 'application/json'
                } : {})
            },
            ...(body ? {
                body: JSON.stringify(body)
            } : {})
        });
    } catch (err) {
        throw Error(
            'Unable to connect to GitHub. Check your network connection.'
        );
    }

    let data;

    try {
        data = await r.json();
    } catch {
        throw Error(
            'GitHub response ' + r.status +
            ' — ' + (path || repo)
        );
    }

    if (!r.ok) {
        throw Error(
            'GitHub ' + r.status +
            ': ' + (data.message || 'Request failed') +
            ' — ' + (path || repo)
        );
    }

    return data;
}

const refPath = () =>
    '/git/ref/heads/' +
    branch.split('/').map(encodeURIComponent).join('/');

function decode(s) {
    return new TextDecoder().decode(
        Uint8Array.from(
            atob(s.replace(/\s/g, '')),
            c => c.charCodeAt(0)
        )
    );
}

async function login(form) {
    token = String(form.get('token')).trim();

    try {
        const r = await api('');

        if (r.permissions && !r.permissions.push) {
            throw Error(
                'This credential has no repository write access.'
            );
        }

        branch =
            String(form.get('branch')).trim() ||
            r.default_branch;

        const ref = await api(refPath());

        base = ref.object.sha;
        known.clear();

        for (const file of [
            'projects.js',
            'content.js',
            'translations.js'
        ]) {
            const remote = await api(
                '/contents/' +
                folder +
                file +
                '?ref=' +
                encodeURIComponent(base)
            );

            const local = await fetch(file, {
                cache: 'no-store'
            });

            if (
                !local.ok ||
                decode(remote.content) !== await local.text()
            ) {
                throw Error(
                    'Published page and repository content differ: ' +
                    folder + file +
                    '. Wait for deployment, reload, and try again.'
                );
            }

            known.set(file, remote.sha);
        }

        original = snapshot();

        setMode(true);

        say('Signed in · edit images or text directly');

    } catch (e) {
        token = '';
        throw e;
    }
}

entry.onclick = () => modal(
    'Administrator login — GitHub access token',
    [
        {
            label: 'GitHub personal access token (not your account password)',
            name: 'token',
            type: 'password',
            required: true
        },
        {
            label: 'Pages source branch (blank = default branch)',
            name: 'branch'
        }
    ],
    login,
    'Sign in'
);

function rootOf(el) {
    return el.closest('main > section');
}

function capture(root) {
    if (!root || root.id === 'stage') return;

    const clone = root.cloneNode(true);

    clone.querySelector('.profile-projects')?.remove();

    for (const img of clone.querySelectorAll('img')) {
        const path = img.dataset.draftPath;

        if (path) {
            img.setAttribute('src', path);
            delete img.dataset.draftPath;
        }
    }

    content[root.id] = clone.innerHTML;

    mark();
}

function showAssets() {
    for (const img of document.querySelectorAll('main img')) {
        const path =
            img.dataset.draftPath ||
            img.getAttribute('src');

        if (assets.has(path)) {
            img.dataset.draftPath = path;
            img.src = assets.get(path).url;
        }
    }
}

window.addEventListener(
    'portfolio-render',
    showAssets
);

async function upload(file) {
    if (
        !(file instanceof File) ||
        !file.size ||
        !/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)
    ) {
        throw Error(
            'Choose a JPG, PNG, WebP, GIF or AVIF image.'
        );
    }

    if (file.size > 15 * 1024 * 1024) {
        throw Error('Image must be under 15 MB.');
    }

    const ext = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/avif': 'avif'
    }[file.type];

    const path =
        'images/upload-' +
        Date.now() +
        '-' +
        crypto.randomUUID() +
        '.' +
        ext;

    assets.set(path, {
        file,
        url: URL.createObjectURL(file)
    });

    return path;
}

function replaceImage(img) {
    modal(
        'Replace image',
        [
            {
                label: 'New image',
                name: 'file',
                type: 'file',
                required: true
            },
            {
                label: 'Image description (alt text)',
                name: 'alt',
                value: img.alt
            }
        ],
        async f => {
            const path = await upload(f.get('file'));

            if (img.id === 'cover') {
                portfolio.current.img = path;
                portfolio.current.alt = String(f.get('alt'));

                mark();
                portfolio.draw();
            } else {
                img.dataset.draftPath = path;
                img.src = assets.get(path).url;
                img.alt = String(f.get('alt'));

                capture(rootOf(img));
            }
        }
    );
}

function editCaption() {
    const p = portfolio.current;

    modal(
        'Project caption',
        [
            {
                label: 'English title',
                name: 'nameEn',
                value:
                    p.nameEn ||
                    translations.en[p.nameKey] ||
                    p.name
            },
            {
                label: '中文标题',
                name: 'nameZh',
                value:
                    p.nameZh ||
                    translations.zh[p.nameKey] ||
                    p.name
            },
            {
                label: 'English caption',
                name: 'descEn',
                value:
                    p.descEn ||
                    translations.en[p.descKey] ||
                    p.desc,
                type: 'textarea'
            },
            {
                label: '中文说明',
                name: 'descZh',
                value:
                    p.descZh ||
                    translations.zh[p.descKey] ||
                    p.desc,
                type: 'textarea'
            }
        ],
        async f => {
            for (const k of [
                'nameEn',
                'nameZh',
                'descEn',
                'descZh'
            ]) {
                p[k] = String(f.get(k));
            }

            mark();
            portfolio.draw();
        }
    );
}

function editText(el) {
    const key = el.dataset.i18n;

    const bilingual =
        key ||
        (
            'en' in el.dataset &&
            'zh' in el.dataset
        );

    const en = key
        ? translations.en[key]
        : el.dataset.en;

    const zh = key
        ? translations.zh[key]
        : el.dataset.zh;

    modal(
        'Edit text',
        bilingual
            ? [
                {
                    label: 'English',
                    name: 'en',
                    type: 'textarea',
                    value: en || el.textContent.trim()
                },
                {
                    label: '中文',
                    name: 'zh',
                    type: 'textarea',
                    value: zh || el.textContent.trim()
                }
            ]
            : [
                {
                    label: 'Text',
                    name: 'text',
                    type: 'textarea',
                    value: el.textContent.trim()
                }
            ],
        async f => {
            if (key) {
                delete el.dataset.i18n;

                el.dataset.en = String(f.get('en'));
                el.dataset.zh = String(f.get('zh'));

                el.textContent =
                    el.dataset[portfolio.lang];

            } else if (bilingual) {
                el.dataset.en = String(f.get('en'));
                el.dataset.zh = String(f.get('zh'));

                el.textContent =
                    el.dataset[portfolio.lang];

            } else {
                el.textContent = String(f.get('text'));
            }

            capture(rootOf(el));
        }
    );
}

document.addEventListener(
    'click',
    e => {
        if (
            !editing ||
            busy ||
            !e.target.closest('main') ||
            e.target.closest('.profile-projects')
        ) {
            return;
        }

        const img = e.target.closest('img');

        if (img) {
            e.preventDefault();
            e.stopPropagation();

            replaceImage(img);
            return;
        }

        if (e.target.closest('#caption')) {
            e.preventDefault();
            e.stopPropagation();

            editCaption();
            return;
        }

        const el = e.target.closest(
            '[data-i18n],[data-en][data-zh],p,h1,h2,h3,h4,figcaption,small,time,strong,span,b'
        );

        if (
            el &&
            !el.closest('a') &&
            !el.querySelector(
                'img,video,iframe,object,a'
            )
        ) {
            e.preventDefault();
            e.stopPropagation();

            editText(el);
        }
    },
    true
);

function activeRoot() {
    return [
        ...document.querySelectorAll('main > section')
    ].find(x => !x.hidden);
}

function addImage() {
    const root = activeRoot();

    if (!root || root.id === 'stage') {
        say('Open a project detail before adding images.');
        return;
    }

    modal(
        'Add image',
        [
            {
                label: 'Image',
                name: 'file',
                type: 'file',
                required: true
            },
            {
                label: 'Caption',
                name: 'caption'
            }
        ],
        async f => {
            const path = await upload(f.get('file'));

            const fig = document.createElement('figure');
            const img = document.createElement('img');
            const cap = document.createElement('figcaption');

            img.src = assets.get(path).url;
            img.dataset.draftPath = path;
            img.alt = String(f.get('caption'));

            cap.textContent = img.alt;

            fig.append(img, cap);

            root.insertBefore(
                fig,
                root.querySelector(':scope > footer') || null
            );

            capture(root);
        }
    );
}

function manage() {
    const opts = [
        {
            value: '',
            label: '— Choose —'
        },
        ...projects.map(p => ({
            value: p.id,
            label: p.nameEn || p.name
        }))
    ];

    modal(
        'Manage projects',
        [
            {
                label: 'Featured 001',
                name: 'one',
                type: 'select',
                options: opts,
                value: featured[0],
                required: true
            },
            {
                label: 'Featured 002',
                name: 'two',
                type: 'select',
                options: opts,
                value: featured[1],
                required: true
            },
            {
                label: 'Featured 003',
                name: 'three',
                type: 'select',
                options: opts,
                value: featured[2],
                required: true
            },
            {
                label: 'Action',
                name: 'action',
                type: 'select',
                options: [
                    {
                        value: 'save',
                        label: 'Save featured order'
                    },
                    {
                        value: 'add',
                        label: 'Add a new project'
                    },
                    {
                        value: 'delete',
                        label: 'Remove selected project'
                    },
                    {
                        value: 'up',
                        label: 'Move selected project up'
                    },
                    {
                        value: 'down',
                        label: 'Move selected project down'
                    }
                ],
                value: 'save'
            },
            {
                label: 'Selected project (for remove / reorder)',
                name: 'selected',
                type: 'select',
                options: opts
            }
        ],
        async f => {
            const a = f.get('action');

            const ids = [
                'one',
                'two',
                'three'
            ].map(k => f.get(k));

            if (new Set(ids).size !== 3) {
                throw Error(
                    'Choose three different featured projects.'
                );
            }

            featured.splice(
                0,
                featured.length,
                ...ids
            );

            mark();

            if (a === 'add') {
                setTimeout(newProject, 0);
                return;
            }

            const id = f.get('selected');

            const i = projects.findIndex(
                p => p.id === id
            );

            if (a === 'delete') {
                if (i < 0 || featured.includes(id)) {
                    throw Error(
                        'Select a non-featured project to remove.'
                    );
                }

                if (!confirm(
                    'Remove this project from the site?'
                )) {
                    return;
                }

                location.hash = 'about';

                projects.splice(i, 1);

                delete content['detail-' + id];

                document
                    .getElementById('detail-' + id)
                    ?.remove();
            }

            if (a === 'up' || a === 'down') {
                const j = i + (a === 'up' ? -1 : 1);

                if (
                    i >= 0 &&
                    j >= 0 &&
                    j < projects.length
                ) {
                    [projects[i], projects[j]] =
                        [projects[j], projects[i]];
                }
            }

            portfolio.draw();
        }
    );
}

function newProject() {
    modal(
        'New project',
        [
            {
                label: 'Title',
                name: 'title',
                required: true
            },
            {
                label: 'Caption',
                name: 'caption'
            },
            {
                label: 'Cover',
                name: 'file',
                type: 'file',
                required: true
            },
            {
                label: 'Introduction',
                name: 'intro',
                type: 'textarea'
            }
        ],
        async f => {
            const path = await upload(f.get('file'));

            const id = 'work-' + Date.now();
            const name = String(f.get('title'));

            projects.push({
                id,
                name,
                desc: String(f.get('caption')),
                img: path,
                alt: name
            });

            const root = document.createElement('section');

            root.className = 'detail';
            root.id = 'detail-' + id;
            root.hidden = true;

            const h = document.createElement('h1');
            h.textContent = name;

            const p = document.createElement('p');
            p.textContent = String(f.get('intro'));

            root.append(h, p);

            document.querySelector('main').append(root);

            capture(root);

            location.hash = 'project-' + id;
        }
    );
}

async function toBase64(file) {
    const bytes = new Uint8Array(
        await file.arrayBuffer()
    );

    let s = '';

    for (
        let i = 0;
        i < bytes.length;
        i += 32768
    ) {
        s += String.fromCharCode(
            ...bytes.subarray(i, i + 32768)
        );
    }

    return btoa(s);
}

async function publish() {
    if (
        !dirty ||
        busy ||
        !confirm(
            'Publish draft to GitHub? Visitors will see changes after Pages deploys.'
        )
    ) {
        return;
    }

    busy = true;
    syncBar();

    try {
        say('Checking repository…');

        const head = (
            await api(refPath())
        ).object.sha;

        if (head !== base) {
            throw Error(
                'Repository changed since login. Do not overwrite it: reload after saving your draft separately.'
            );
        }

        const commit = await api(
            '/git/commits/' + base
        );

        const tree = [];

        const source = {
            'projects.js':
                'const featured = ' +
                JSON.stringify(featured, null, 2) +
                ';\n' +
                'const projects = ' +
                JSON.stringify(projects, null, 2) +
                ';\n',

            'content.js':
                'const content = ' +
                JSON.stringify(content, null, 2) +
                ';\n',

            'translations.js':
                'const translations = ' +
                JSON.stringify(translations, null, 2) +
                ';\n'
        };

        for (
            const [path, text]
            of Object.entries(source)
        ) {
            tree.push({
                path: folder + path,
                mode: '100644',
                type: 'blob',
                content: text
            });
        }

        for (const [path, a] of assets) {
            say('Uploading ' + path + '…');

            const blob = await api(
                '/git/blobs',
                'POST',
                {
                    content: await toBase64(a.file),
                    encoding: 'base64'
                }
            );

            tree.push({
                path: folder + path,
                mode: '100644',
                type: 'blob',
                sha: blob.sha
            });
        }

        say('Creating commit…');

        const t = await api(
            '/git/trees',
            'POST',
            {
                base_tree: commit.tree.sha,
                tree
            }
        );

        const c = await api(
            '/git/commits',
            'POST',
            {
                message: 'Update portfolio through visual editor',
                tree: t.sha,
                parents: [base]
            }
        );

        if (
            (await api(refPath())).object.sha !== base
        ) {
            throw Error(
                'Branch changed during upload. Nothing was published.'
            );
        }

        await api(
            '/git/refs/heads/' +
            branch.split('/').map(encodeURIComponent).join('/'),
            'PATCH',
            {
                sha: c.sha,
                force: false
            }
        );

        base = c.sha;
        dirty = false;
        original = snapshot();

        say(
            'Committed to GitHub. Wait for Pages deployment before opening the public link.'
        );

        setMode(false);

    } catch (e) {
        say(e.message || String(e));

    } finally {
        busy = false;
        syncBar();
    }
}

function logout() {
    if (busy) return;

    if (
        dirty &&
        !confirm(
            'Discard unpublished changes and reload?'
        )
    ) {
        return;
    }

    token = '';
    location.reload();
}

window.addEventListener(
    'beforeunload',
    e => {
        if (dirty) {
            e.preventDefault();
            e.returnValue = '';
        }
    }
);

})();