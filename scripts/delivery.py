"""Use the app model at build time to deliver the first search without a full index."""
import gzip
import json
import shutil
import subprocess
from pathlib import Path


def directory(data, records, sources):
    script = Path(__file__).with_name('search.mjs')
    page = json.loads(subprocess.check_output(['node', str(script), str(data)]))
    ids = page.pop('ids')
    wanted = set(ids)
    details = {r['id']: r for r in records if r['id'] in wanted}
    page['records'] = [details[k] for k in ids]
    page['sources'] = sources
    return page


def compress(path):
    with path.open('rb') as raw, path.with_suffix(path.suffix+'.gz').open('wb') as dest:
        with gzip.GzipFile(filename='', fileobj=dest, mode='wb', compresslevel=6, mtime=0) as packed:
            shutil.copyfileobj(raw, packed)


def download(data, file, title, prefix='data/'):
    size = (data / file).stat().st_size / 1_000_000
    return f'<a href="{prefix}{file}" download>{title} ({size:.1f} MB)</a>'


def bulk_links(data):
    for name in ('records.csv', 'latest.json'):
        compress(data / name)
    return ''.join('<p>'+download(data, file+'.gz', label+' · gzip')+' · '+
                   download(data, file, 'Plain '+kind)+'</p>'
                   for file,label,kind in [('records.csv','Complete normalized CSV','CSV'),
                                            ('latest.json','Records and provenance JSON','JSON')])


def sizes(out, page):
    paths = ['index.html', 'data/'+page['file'], 'data/search.json', 'data/latest.json',
             'data/latest.json.gz', 'data/records.csv', 'data/records.csv.gz']
    if page.get('numberFile'):
        paths.append('data/'+page['numberFile'])
    amounts = {name:(out / name).stat().st_size for name in paths}
    (out / 'data/sizes.json').write_text(json.dumps(amounts, sort_keys=True)+'\n')
    # Review growth without blocking scheduled collection of new licences.
    for name, limit in [('index.html',150_000), ('data/'+page['file'],8_000_000),
                        ('data/latest.json',85_000_000), ('data/records.csv',70_000_000)]:
        if amounts[name] > limit:
            print(f'::warning::{name} grew to {amounts[name]:,} bytes. Review the {limit:,} byte budget.')
    print('Publication bytes', amounts)
