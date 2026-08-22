# Seal reader

Opens a timelock-encrypted trading-journal entry that is carried **inside
the link itself**.

A published seal looks like this:

```
https://trading-journal-seal.github.io/app/#LS0tLS1CRUdJTiBBR0Ug…
```

Everything after `#` is the ciphertext. Browsers never send a URL
fragment to a server, so this page is fetched as a plain static file and
the entry is decrypted **in your own browser**, against a signature
published by the [drand](https://drand.love) network. Whoever hosts this
page learns nothing about any entry.

## Why it can't be opened early

The entry is encrypted to a future drand round — 17:00 New York, the
close of the session it was written for. Until the network signs that
round, the key to open it does not exist anywhere, including with the
person who wrote the entry. That is the point: a plan published this way
provably predates its own outcome.

## You do not have to trust this page

The ciphertext is standard [age](https://age-encryption.org)/tlock, so
it opens with tools that have nothing to do with this repository:

- paste it into [Timevault](https://timevault.drand.love), drand's own
  decryptor, or
- run drand's CLI:

  ```sh
  go install github.com/drand/tlock/cmd/tle@latest
  tle --decrypt entry.age
  ```

  (take the part after `#`, base64url-decode it, and you have the
  `.age` file).

If the two disagree, the tools are right and this page is lying.

## Verifying this page

`index.html` at the repository root is what GitHub Pages serves, built
from `source/`:

```sh
cd source
npm ci                 # `ci`, not `install` — see below
npm run build          # prints the sha256 of the built file
```

Compare that hash with the page being served:

```sh
curl -s https://trading-journal-seal.github.io/app/ | sha256sum
```

They should match. A mismatch means the served page is not this source.

Use `npm ci`, not `npm install`: the hash only reproduces with the exact
bundler the file was built with, so versions are pinned and the lockfile
is committed. A newer minifier produces a byte-different — and perfectly
correct — file, which would look like tampering.

## What it is

One HTML file, ~168 kB, no build step at runtime and no requests of its
own except to drand for the round signature. No analytics, no cookies,
no storage.

## Licence

MIT.
