# Eticheta vie · prototip Jidvei Scintti

Site static, fără build: merge direct pe GitHub Pages.

| Fișier | Ce este |
|---|---|
| `index.html` | Pagina de prezentare (linkul pe care îl trimiți) |
| `eticheta.html` | Experiența de pe telefon: scanare → povestea Fetei din Blaj → comandă |
| `dashboard.html` | Panoul comercial (date demonstrative + evenimente live din demo) |
| `gift.html` | Cutia care vorbește: generator de cadou corporate cu QR |
| `party.html` + `toast.html` | Peretele de scântei: ecranul mare + telefonul invitatului |
| `config.js` | Brandul: schimbi doar acest fișier pentru alt client (ex. Murfatlar) |
| `track.js` | Jurnalul de evenimente (acum în browser; în producție, spre server) |

## Ce mai trebuie pentru scanarea reală
1. Poza etichetei Scintti (din față, dreaptă, fără reflexii) → se generează `targets.mind`.
2. Fișierul `targets.mind` pus în rădăcina site-ului. `eticheta.html` îl detectează singur.
3. Opțional: vocea înregistrată în `audio/1.mp3` … `audio/5.mp3`.

## Publicare pe GitHub Pages
Repo → Settings → Pages → Deploy from branch → `main` / root.
Camera funcționează doar pe HTTPS (GitHub Pages oferă HTTPS automat).
