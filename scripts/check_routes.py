"""Check the built sitemap against local Wrangler, including redirects and metadata."""
from html.parser import HTMLParser
from urllib.request import urlopen
from xml.etree import ElementTree

base = 'http://127.0.0.1:3000'
site = 'https://turup.app'

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.fields = {}
    def handle_starttag(self, name, attrs):
        values = dict(attrs)
        if name == 'link' and values.get('rel') == 'canonical':
            self.fields.setdefault('canonical', []).append(values['href'])
        if name == 'meta':
            field = values.get('name') or values.get('property')
            self.fields.setdefault(field, []).append(values.get('content'))
        if name in ['title', 'h1', 'html']:
            self.fields.setdefault(name, []).append(values.get('lang', '') if name == 'html' else name)

tree = ElementTree.fromstring(urlopen(base+'/sitemap.xml').read())
pages = [node.text for node in tree.findall('.//{*}loc')]
issues = []
for url in pages:
    assert url.startswith(site+'/')
    local = url.replace(site,base,1)
    response = urlopen(local, timeout=5)
    parser = Metadata()
    parser.feed(response.read().decode())
    fields = parser.fields
    if response.geturl()!=local:
        issues.append((url, 'redirect',response.geturl()))
    if fields.get('canonical') != [url]:
        issues.append((url, 'canonical',fields.get('canonical')))
    for field in ('html','title','description','h1','og:title','og:image','og:url'):
        if len(fields.get(field, []))!=1 or not fields[field][0]:
            issues.append((url,field,fields.get(field)))
print('Checked', len(pages),'pages')
for issue in issues:
    print(issue)
assert not issues
