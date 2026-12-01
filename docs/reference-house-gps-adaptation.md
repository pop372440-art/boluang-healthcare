# Patient-house GPS reference and Bo Luang adaptation

Reviewed 1 December 2026. Reference: https://junphapatientshousegps.lovable.app/

## Observed reference architecture

Public interface identifies Junpha rescue, Rong Kwang Subdistrict Municipality, Phrae.
Three views: exact house-number search with village/tambon/local-authority filters;
satellite map; aggregate dashboard by locality and village. Search displays one address
at a time with previous/next navigation, Google Maps directions and embedded Street View.
Map attribution identifies Leaflet and Esri tiles. Lovable hosting is visible.
The interface displayed 4,734 address records; this is its displayed total, not independently
verified coverage or service outcomes. Its first displayed location was a public district-office address.

A voice-search button and a current-location button are present; microphone/geolocation
permission was not requested or tested. Data update controls were not used to mutate the reference.
No private patient details were sought, exported or copied into Bo Luang.

Backend provider, database schema, auth, RLS, sync mechanism, internal services and source
license are unknown from this UI review. Do not claim its backend is Supabase or Sheets
merely because it is hosted by Lovable. This is an independent implementation of observable
workflow concepts, not a copy of source, assets, credentials or patient data.

Award context: a Chiang Mai News report identifies Rong Kwang as first prize, subdistrict
municipality/general category FY2569, and names the innovation “จันผา อาสา ทำดี :
สืบพิกัดบ้าน สืบชะต๋าชีวิต (Patient’s House GPS)”. The award belongs to the municipal
assessment; the public web app alone does not establish why it won or whether the current
web version was the assessed version.
https://www.chiangmainews.co.th/politics/4085822/

## Implemented adaptation

New authenticated “สืบค้นบ้านผู้รับบริการ” view, separate from public facility map:
- Reuses the server-scoped registry and existing default bedridden/group/village/unit/risk/search filters.
- Exact house-number parsing supports Thai digits and slash suffixes; ambiguous addresses stay unknown.
- One patient record per page, stable selection after refresh, safe pagination after filtering.
- Existing masking governs names, addresses, photos and links. Exact coordinates and Google Maps/
  directions/Street View preserve the existing Admin-only policy. No new roles are granted.
- Street View is an external link, loaded only when chosen; no borrowed API key or hidden tracking iframe.
- Village completeness shows registry count, valid coordinates and unclear house numbers for villages 1–13.
- Counts are explicitly patient records, not unique houses, visits, clinical outcomes or population coverage.
- Loading, failure, stale, unauthenticated and empty results remain distinct.
- No schema migration, production writes, sample patient insertion or anonymous patient API.

## Target architecture for Bo Luang

Public facility map and approved aggregate outcomes
→ authenticated Vercel API (session verification, role and village scope)
→ Google Sheets via existing token-authenticated Apps Script bridge (registry/photo/GPS)
+ Supabase (verified patient-code-linked clinical history).

House directory and map are read models of the same authorized registry. Do not join clinical
records by name or house number: several people can share a house and house numbers repeat by village.
A durable household entity would require municipality-approved household identifiers and migration,
not a count inferred from address text. Preserve existing field-capture roles and Apps Script.

## Next phases requiring real municipal/service evidence

1. Verify private photo access, deployed RLS, role/village rejection and backup restore in production.
2. Data quality: structured house number + verified location, collected_at/verified_at, provenance,
   responsible officer, duplicates review; no automatic overwrite of uncertain matches.
3. Care workflow: request → assignment → planned visit → actual visit → professional review →
   referral → acknowledged follow-up → closure, with due dates, owners and append-only audit.
4. Award evidence: FY2569 baseline, outputs/outcomes/impact, participation records, satisfaction
   method, full operating costs and an evidence ID mapped to each applicable manual criterion.
5. Consented, scoped clinical consultation if describing the service as telehealth. No claim of
   automatic IoMT, realtime alerts, clinical certification or full privacy compliance without verification.

The FY2570 manual requires innovation results by FY2569. New features developed after September
2026 must be described as later improvements, not backdated evidence of FY2569 operation.

## Validation

97 automated tests pass, including exact-search ambiguity, Thai numerals, missing coordinates,
masking, role boundaries, pagination and existing auth/filter/map tests. No real patient writes or
staff credentials used. Live authenticated end-to-end acceptance is still required.
