"""An agent skill that fixes accessibility findings in a website's source.

One file for every website and every agent: plain instructions and curl calls, with the
front matter of the open Agent Skills format (SKILL.md) for agents that load skills.
The agent works out which website a repository belongs to, reads the findings from the
token API, fixes them in the source, and asks for a new scan to confirm.
"""

SKILL_NAME = 'a11y-fix'
KEY_VARIABLE = 'A11Y_API_KEY'


def fix_skill(api_base: str) -> str:
    """SKILL.md for fixing any website the API key's owner can edit."""
    api = f'{api_base}/api/v1'
    auth = f'-H "X-API-Key: ${KEY_VARIABLE}"'
    return f"""---
name: {SKILL_NAME}
description: Fix the accessibility problems that the accessibility scanner at {api_base} found on a website, in the repository that holds the website's source, and confirm the fixes with a new scan. Use when asked to fix accessibility, a11y or WCAG issues on a site, or to work through its accessibility report. Works for one website or several.
---

# Fix a website's accessibility findings

The accessibility scanner at {api_base} scans **live** websites and records each
problem (rule, impact, failing element). You are in a repository that holds the source
of one or more of those websites. Your job: fix the problems in the source, then
confirm with a new scan.

Everything here is plain HTTP; use `curl` or any HTTP client you have.

## Before you start

- The API key is in the environment variable `{KEY_VARIABLE}`. If it is not set, stop
  and ask the owner to create one at {api_base}/settings (API Keys) and export it.
  Never write the key into a file, a commit, or your output.
- Work on a new branch. Do not push, merge, or deploy unless the owner asks you to.

## 1. Find the website

If the owner named a website or gave a URL, use it. Otherwise work out which live
site this repository is published as: look for a CNAME file, a site or base URL in the
configuration, deploy settings, or the README. Then look it up:

```
curl -s {auth} "{api}/websites?host=<hostname>"
curl -s {auth} "{api}/websites?search=<part of the URL>"
```

Each item has an `id` and a `url`. The list also contains public websites the owner
does not manage, so do not guess: if no website matches, or more than one could, show
the owner the candidates and ask. Use the `id` as `<website_id>` below.

Several websites: a repository can publish more than one (for example a main site and
a subsite), and the owner may ask for all of their sites. Do steps 2 to 4 for one
website at a time, with its own commits, and keep the results apart in the report. In
another repository, start again from this step.

## 2. Get the findings

```
curl -s {auth} "{api}/websites/<website_id>/report?format=agent"
```

This returns markdown: one section per rule with its impact, the pages affected, and
each failing element's CSS selector and HTML. Use `format=json` for the same data as
JSON. If it lists no issues, say so and go to the next website.

For how to fix a rule, read its guide (no key needed; 404 means there is no guide, so
use the `Reference` link in the findings):

```
curl -s {api_base}/api/guides/<rule-id>/
```

## 3. Fix them in the source

Work from critical to serious to moderate to minor.

- The selectors and HTML describe the rendered page. Find where that markup comes
  from: search the source for the element's text, class names, or attributes. When
  many pages share a finding, the cause is a shared template, layout, component, or
  stylesheet; fix it there once.
- Fix the cause. Do not make a finding disappear without helping the person it
  affects: no `aria-hidden` or `role="presentation"` on meaningful content, no empty
  `alt` on an image that carries information, no deleting content, no `tabindex="-1"`
  to dodge a focus rule.
- Text you cannot know is the owner's to write: alt text for an image you cannot
  interpret, a link's real purpose, a form field's meaning. Make your best proposal and
  list each one for the owner to confirm.
- Colour contrast: change the failing colour by the smallest step that reaches 4.5:1
  (3:1 for large text) and keep the site's palette recognisable. List every colour you
  changed.
- Leave alone what you cannot reach from this repository (embedded third-party
  widgets, content kept in a CMS database, generated files whose source is elsewhere).
  List these with what the owner has to do.
- If the project has a build, linter, or tests, run them before you finish.

## 4. Confirm

The scanner only sees the deployed site. If you can run the site locally and have a
browser, check your changes there first. Once the owner has deployed, ask for a scan:

```
curl -s -X POST {auth} {api}/websites/<website_id>/scan
curl -s {auth} {api}/scans/<task_id>
```

The first call returns `task_id`; a 403 means the key's owner may not scan this
website, so stop and tell the owner. Poll the second every 30 seconds until `state` is
`SUCCESS` (or `FAILURE`); a scan of a large site takes several minutes, and scan
requests are limited to 5 a minute. Then get the findings again as in step 2. Fix what
remains and repeat; stop when a round fixes nothing new.

If the changes are not deployed yet, do not scan: say that the fixes are unconfirmed
until the site is deployed and scanned.

## 5. Report to the owner

For each website:

- Fixed: each rule, what you changed and in which file.
- Needs the owner: proposed alt text and labels to confirm, colours changed, and
  anything that must be fixed outside this repository.
- Still failing after the last scan, and why.
- Whether the fixes were confirmed by a scan or are waiting for a deploy.

Automated scans find only part of the accessibility problems on a page. A clean scan
is not proof the site is accessible; say so, and do not claim more.
"""
