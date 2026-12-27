"""Changes to the captured Wix content: the privacy policy of the new site, and no AGB page (Wix sample text)."""
import copy, re

GITHUB = ('3.1.4.  Empfänger der Daten', 'Unsere Website wird bei GitHub Pages gehostet, einem Dienst der GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA. GitHub verarbeitet beim Aufruf der Website Ihre IP-Adresse aus Sicherheitsgründen. Dabei können Daten in die USA übermittelt werden. GitHub ist nach dem EU-U.S. Data Privacy Framework zertifiziert (Angemessenheitsbeschluss nach Art 45 DSGVO); ergänzend stützt sich GitHub auf Standardvertragsklauseln (Art 46 DSGVO).')
LOCAL = ('3.1.8.  Lokale Speicherung', 'Unsere Website verwendet keine Cookies und keine Analysedienste. Wenn Sie den Chat auf einem Mobilgerät nutzen, wird in Ihrem Browser ein technischer Wert zur Höhe der Bildschirmtastatur gespeichert. Er enthält keine personenbezogenen Daten und wird nicht an uns übermittelt.')
CHAT = ('Über den Chat auf unserer Website verarbeiten wir Ihren Namen, Ihre E-Mail-Adresse, Ihre Nachricht und die von Ihnen angehängten Dateien. Zum Schutz vor Missbrauch wird außerdem Ihre IP-Adresse verarbeitet.',)
PROVIDERS = ('3.3.4.  Empfänger der Daten', '// Chat-Nachrichten werden uns per E-Mail zugestellt. Dafür setzen wir folgende Dienstleister ein:',
             'Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, USA (Entgegennahme und Weiterleitung der Nachricht);',
             'Plus Five Five, Inc. („Resend“), 2261 Market Street #5039, San Francisco, CA 94114, USA (E-Mail-Versand);',
             'Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland (E-Mail-Postfach).')
TRANSFER = ('Bei Chat-Nachrichten werden Daten auch in den USA verarbeitet. Cloudflare, Resend und Google LLC sind nach dem EU-U.S. Data Privacy Framework zertifiziert (Angemessenheitsbeschluss nach Art 45 DSGVO); ergänzend kommen Standardvertragsklauseln (Art 46 DSGVO) zur Anwendung.',)


def norm(el):
    return re.sub(r'\s+', ' ', el.get_text()).strip()


def trim_empty_space(soup):
    """Wix's desktop/tablet privacy page has a fixed minimum height, about 16,000px more than its text needs."""
    fixed = 'min-height:23241px'
    styles = [s for s in soup.find_all('style') if fixed in (s.string or '')]
    if len(styles) != 1 or styles[0].string.count(fixed) != 1:
        raise ValueError('fixed page height not found')
    styles[0].string = styles[0].string.replace(fixed, 'padding-bottom:60px;box-sizing:border-box')


def edit_privacy(soup):
    ps = soup.select('#PAGES_CONTAINER p')

    def find(start):
        hits = [p for p in ps if p.parent is not None and norm(p).startswith(start)]
        if len(hits) != 1:
            raise ValueError(f'{len(hits)} paragraphs start with {start!r}')
        return hits[0]

    def fill(p, lines):
        inner = p.find('span').find('span')
        inner.clear()
        for i, line in enumerate(lines):
            if i:
                inner.append(soup.new_tag('br', attrs={'class': 'wixui-rich-text__text'}))
            inner.append(line.replace('  ', '\u00a0 '))

    def blank_after(p):
        nxt = p.find_next_sibling('p')
        if norm(nxt).strip('\u200b'):
            raise ValueError(f'no blank line after {norm(p)[:40]!r}')
        return nxt

    def add_after(p, lines):
        blank = blank_after(p)
        new = copy.copy(p)
        fill(new, lines)
        blank.insert_after(new)
        new.insert_after(copy.copy(blank))

    fill(find('3.1.4.'), GITHUB)
    for start in ('Es kommt zu keiner Übermittlung', '(iv) Um die Vertragsanbahnung'):
        find(start).extract()
    p = find('3.1.5.')
    text = p.find('span').find('span').find_all(string=re.compile('Die hier erhobenen Daten werden täglich rotiert'))
    if len(text) != 1:
        raise ValueError('3.1.5')
    new = re.sub(r'Die hier erhobenen Daten werden täglich rotiert.*?gespeichert\.', 'Die Server-Logfiles werden von GitHub geführt; wir haben darauf keinen Zugriff. Die Speicherdauer richtet sich nach den Datenschutzbestimmungen von GitHub.', text[0], flags=re.S)
    text[0].replace_with(new)
    p = [x for x in ps if norm(x).startswith('3.1.7.')][0]
    add_after(p, LOCAL)
    p = find('E-Mail-Adresse, Firmenname')
    add_after(p, CHAT)
    fill(find('3.3.4.'), PROVIDERS)
    fill(find('Im Rahmen dieser Verarbeitungstätigkeit kommt es zu keiner'), TRANSFER)
    inner = find('3.3.5.').find('span').find('span')
    inner.append(' Bei Resend werden Chat-Nachrichten 30 Tage gespeichert, technische Protokolle bei Cloudflare höchstens 7 Tage.')
    if 'Bettina Dräxler' in ' '.join(norm(x) for x in soup.select('#PAGES_CONTAINER p') if norm(x) != 'Dr. Bettina Dräxler'):
        raise ValueError('service provider template text left')


def drop_agb_link(soup):
    links = soup.find_all('a', href=re.compile(r'(^|/)agb$'))
    if len(links) != 1:
        raise ValueError(f'{len(links)} AGB links')
    before = links[0].previous_sibling
    if isinstance(before, str) and not before.strip():
        before.extract()
    links[0].extract()
