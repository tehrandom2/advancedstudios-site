#!/usr/bin/env python3
"""Copy public/ of the flooded-cinema repo at one commit into flooded-cinema/, and put ?v=<commit> on the page's own
scripts: Cloudflare and browsers keep .js for up to 4 hours, so a changed script needs a new address.
  tools/publish-cinema.py <path to a flooded-cinema clone> <commit>
Every own script gets the same version, or a module would load twice. vendor/ keeps its plain addresses."""
import io, pathlib, re, shutil, subprocess, sys, tarfile

repo, commit = sys.argv[1:3]
v = subprocess.check_output(["git", "-C", repo, "rev-parse", "--short=7", commit], text=True).strip()
out = pathlib.Path(__file__).resolve().parent.parent / "flooded-cinema"
tar = tarfile.open(fileobj=io.BytesIO(subprocess.check_output(["git", "-C", repo, "archive", v, "public"])))
shutil.rmtree(out, ignore_errors=True)
for m in tar.getmembers():
    if m.isfile():
        p = out / pathlib.PurePosixPath(m.name).relative_to("public")
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(tar.extractfile(m).read())
n = 0
for p in [out / "index.html", *sorted((out / "src").glob("*.js"))]:
    s, k = re.subn(r"""(["'])((?:\./|src/)[\w-]+\.js)\1""", rf"\1\2?v={v}\1", p.read_text())
    p.write_text(s); n += k
left = [f"{p.name}: {x}" for p in out.glob("src/*.js") for x in re.findall(r"""["'`][^"'`\n]*(?<!module)\.js["'`]""", p.read_text())]
print(f"{v}: {n} script addresses versioned; without a version: {left or 'none'}")
