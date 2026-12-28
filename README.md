# TradeLicence

Search Québec RBQ active construction licences by business, licence number, municipality and work category.

Live: https://coolcode.ca/tradelicence/

Enter a business name, place, postal code or licence number to see matches as you type. Each card shows the saved status, restriction, listed work and retrieval date. Choose **Contact and all licence fields** to see the original codes, payment date and other details. **Link to this licence** searches the same number in the latest published snapshot. Use **Shortlist & export** to compare, print and download.

Open **Filters & examples** and use **Common work codes** to switch RBQ subcategories or select the same code again to clear it. Each count applies the search, community, jurisdiction, licence type and shortlist filters before the work code filter. A licence can contribute to several counts. Press Enter in search to move to the records, then **Edit search** to return.

<!-- coolcode:guide -->
Start with Montréal, search a business, postal code or licence number, and add up to six records to a comparison shortlist. Exported CSVs retain source links, editions and retrieval times. Québec active RBQ licences only. A missing match is not evidence of an unlicensed business. This snapshot does not cover inactive licences or all occupations. Confirm the exact legal name, licence number, restrictions and permitted work in the regulator’s current record before hiring. Owner-builder licences are distinct from contractor licences.
<!-- /coolcode:guide -->

## Use the tool

Search freely within the imported records by name, community, postal code or record number. Filter licence types and published work subcategory codes; accents are optional and licence-number punctuation is ignored. Examples are editable. You can type or clear a search while the licence directory loads. The first results use your latest input. Shared links preserve an empty search and the selected filters, so reopening a cleared search will not reapply the Montréal example.

The build indexes complete Canadian postal codes at the end of the published business address. Typing H4R 2K9, H4R2K9 or H4R-2K9 searches the same records. The coverage summary shows how many licence records have a searchable postal code. The address is the published address of the licence holder. It does not identify job sites or confirm a service area. Filter links contain your search words. Compare up to six entries, export the complete filtered selection, print, or copy a search URL. Shortlist identifiers remain in namespaced browser storage; the URL contains filters but not the shortlist. Source links open official websites. There are no accounts, paid rankings or ads.

## Sources and meanings

- **Liste des licences actives de la Régie du bâtiment du Québec** — https://www.donneesquebec.ca/recherche/dataset/licencesactives — Attribution (CC-BY 4.0). Daily active-licence extract. Includes contractors and owner-builders. Annual payment dates are not represented as expiry dates. Category codes retain their publisher meanings; the complete legal scope belongs to RBQ.

The source files are normalized with their provenance. Original raw binaries are not redistributed. The JSON/CSV downloads are derivative public-data products under each source's licence; data licences do not confer rights to third-party names, logos or endorsements. This service is independent of the publishers and is not endorsed by them. No inspection findings, enrolment availability, waiting times, rankings or expiry dates are inferred from absent fields.

## Refresh and publish

Python 3.12+ and Node 24+; no runtime package installation is needed.

```sh
python3 scripts/refresh.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
```

The offline build requires Python 3.11+ and Node.js (CI uses Node 24). The first page embeds the default matches, filter choices, result total and work-code counts computed by the same search model as the interactive directory. With complete ten-digit licence numbers, a small local index maps the number to a batch of licence records. This shortcut is built only when all normalized IDs have ten digits and are unique. A missing index triggers the standard search. Free-text searches, additional pages, other saved IDs and exports use the general search index. Matching licence details load in batches. The build checks that the compact index reproduces every original search field.

The source section lists plain and gzip downloads. Extracting either gzip file gives the original CSV or JSON byte for byte. The existing URLs, including the complete province CSV and `data/search.json`, remain available. Each build publishes file sizes in `data/sizes.json` and warns on growth beyond the budgets in `scripts/delivery.py`. Browser tests check that first-time visitors receive results and can compare them without any data requests.

The build is offline and uses `web/data/latest.json`. `pages.yml` imports daily and on main pushes or manual dispatch, validates completeness and checks count drops before replacing the capture. Any source failure stops publication; the last successful deployment retains its original dates. A successful refresh records the validated normalized snapshot with the GitHub Actions bot identity. Git history retains older captures; builds derive coverage from the chosen capture rather than the present source list.

Enable GitHub Pages with GitHub Actions as its source. Publish only `dist/`; no CNAME belongs here. The scheduled workflow is covered by the generated separate schedule guard and the hub's independently operated watchdog.

## Expand or customize

Edit `config.json`: `presets` accepts `[label, query, province]`; `guide_places` accepts `[province, exact source community]`. For example add `["QC", "Drummondville"]` to create a guide from that covered municipality. Extra guide places need only an offline rebuild; unknown places generate no empty pages. `page_size`, `chunk_size` and `max_shortlist` control the interface and data downloads. Filters and counts come from the capture, not the example list.

To add a province, review its licence and schema, add a source entry (`id`, `kind`, URL or CKAN API/resource ID, title, licence, edition, note, minimum), implement that `kind` in `scripts/refresh.py`, and add parser fixtures. Run the refresh command above and review the resulting coverage before pushing. When changing a source resource, update its edition and notes. A deliberate large registry change requires reviewing `minimum_retained_fraction` rather than bypassing failed validation.

## Search discovery

The offline build writes factual community pages, complete per-community CSVs, canonicals and `sitemap.xml`. The root directory links to every emitted guide. Pages show at most 40 records with an explicit total and links to the full search/export. No arbitrary query permutations or saved personal shortlists enter the sitemap. Related tools and the shared field note explain the source distinctions.

## Checks

Node tests cover filtering, licence-number normalization, safe links and spreadsheet-safe exports. Python tests cover source-specific meanings, completeness failure, stable IDs and real build outputs. `tests/browser_smoke.py` exercises search, comparison, exports and mobile layout in CI using test-only Playwright. See `data-sources.md` for field-level limitations.

The work filter gives short English labels for selected common codes, based on [RBQ’s subclass list](https://www.rbq.gouv.qc.ca/subclasses). These are navigation labels, not the complete permitted scope. Preserve the original code and check the full definition. Qualification codes without a licence category stay separate from work filters.
