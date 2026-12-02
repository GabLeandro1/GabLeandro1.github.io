// ===== Menu hambúrguer =====
const hamburger = document.querySelector(".hamburger");
const nav = document.querySelector(".nav");

hamburger.addEventListener("click", () => nav.classList.toggle("active"));

// ===== Projetos (repositórios do GitHub) =====
const GITHUB_USER = "GabLeandro1";
const projectsContainer = document.getElementById("projects-container");

// Evita injeção de HTML vinda dos nomes/descrições dos repositórios
function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// Busca todas as páginas (a API retorna no máximo 100 por página)
async function fetchAllRepos(user) {
    const repos = [];
    let page = 1;

    while (true) {
        const response = await fetch(
            `https://api.github.com/users/${user}/repos?per_page=100&page=${page}&sort=updated`,
            { headers: { Accept: "application/vnd.github+json" } }
        );

        if (!response.ok) {
            if (response.status === 403) {
                throw new Error("Limite de requisições da API do GitHub atingido. Tente novamente mais tarde.");
            }
            throw new Error(`Erro ao buscar repositórios (status ${response.status}).`);
        }

        const data = await response.json();
        repos.push(...data);

        if (data.length < 100) break; // última página
        page++;
    }

    return repos;
}

// Imagem de pré-visualização gerada pelo GitHub (usada enquanto carrega ou se o README não tiver imagem)
function fallbackImage(repo) {
    return `https://opengraph.githubassets.com/1/${GITHUB_USER}/${encodeURIComponent(repo.name)}`;
}

// Transforma o caminho da imagem do README em uma URL que o navegador consegue abrir
function resolveImageUrl(src, repo) {
    src = src.trim();
    const rawBase = `https://raw.githubusercontent.com/${GITHUB_USER}/${encodeURIComponent(repo.name)}/${repo.default_branch}/`;

    // https://github.com/user/repo/blob/branch/arquivo.png -> raw.githubusercontent.com
    const blob = src.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/i);
    if (blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3].split("?")[0]}`;

    if (/^https?:\/\//i.test(src)) return src;   // URL absoluta
    if (src.startsWith("//")) return "https:" + src;

    // caminho relativo ao repositório (ex.: docs/print.png, ./img/tela.png, /img/tela.png)
    const path = src.replace(/^\.?\//, "").split("?")[0];
    return rawBase + path.split("/").map(encodeURIComponent).join("/");
}

// Ignora selos (badges) como shields.io, que não são imagens do projeto
function isBadge(url) {
    return /shields\.io|badge|badgen|travis-ci|codecov|img\.shields|github\.com\/[^/]+\/[^/]+\/workflows/i.test(url);
}

// Lê o README e devolve a primeira imagem do projeto (ou null)
async function findReadmeImage(repo) {
    try {
        const url = `https://raw.githubusercontent.com/${GITHUB_USER}/${encodeURIComponent(repo.name)}/${repo.default_branch}/README.md`;
        const response = await fetch(url);
        if (!response.ok) return null;

        const text = await response.text();
        const found = [];

        // Markdown: ![alt](caminho "título")
        for (const m of text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) {
            found.push({ index: m.index, src: m[1] });
        }
        // HTML: <img src="caminho">
        for (const m of text.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
            found.push({ index: m.index, src: m[1] });
        }

        found.sort((a, b) => a.index - b.index);
        const first = found.find(item => !isBadge(item.src));
        return first ? resolveImageUrl(first.src, repo) : null;
    } catch (error) {
        return null;
    }
}

// Mesmo layout dos projetos: título + imagem clicável
function createProjectBox(repo) {
    const title = repo.name;
    const image = fallbackImage(repo);

    return `
        <div class="projects-box">
            <h1 class="projects-title">${escapeHTML(title)}</h1>
            <a class="projects-item" href="${repo.html_url}" target="_blank" rel="noopener noreferrer">
                <img id="img" data-repo="${escapeHTML(repo.name)}" src="${image}" alt="Imagem do projeto ${escapeHTML(title)}" loading="lazy">
            </a>
        </div>
    `;
}

// Troca a imagem padrão pela imagem do README, quando existir
function applyReadmeImages(repos) {
    const images = new Map(
        [...projectsContainer.querySelectorAll("img[data-repo]")].map(img => [img.dataset.repo, img])
    );

    repos.forEach(async repo => {
        const url = await findReadmeImage(repo);
        const img = images.get(repo.name);
        if (!url || !img) return;

        // se a imagem do README não carregar, volta para a pré-visualização do GitHub
        img.onerror = () => {
            img.onerror = null;
            img.src = fallbackImage(repo);
        };
        img.src = url;
    });
}

async function loadProjects() {
    if (!projectsContainer) return;

    projectsContainer.innerHTML = `<p class="description">Carregando projetos...</p>`;

    try {
        const repos = (await fetchAllRepos(GITHUB_USER))
            .filter(repo => repo.name.toLowerCase() !== GITHUB_USER.toLowerCase()); // ignora o repositório do perfil (README)

        if (repos.length === 0) {
            projectsContainer.innerHTML = `<p class="description">Nenhum projeto público encontrado.</p>`;
            return;
        }

        projectsContainer.innerHTML = repos.map(createProjectBox).join("");
        applyReadmeImages(repos);
    } catch (error) {
        console.error(error);
        projectsContainer.innerHTML = `<p class="description">${escapeHTML(error.message)}</p>`;
    }
}

loadProjects(); // o script usa defer, então o DOM já está pronto