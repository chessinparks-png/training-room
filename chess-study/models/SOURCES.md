# Maia models and the ONNX runtime: sources and licences

Vendored for `src/maia-engine.js` (spike: Maia plays offline in the app). Nothing is loaded from a CDN at runtime.
`scripts/build.js` copies these files to `dist/app/models/` and `dist/app/ort/`. The service worker precaches the runtime and the
1900 model only; each other rating's model is fetched and cached the first time it is selected (cache `tp-maia-models`, kept across
app updates), so it plays offline afterwards. The engine fetches only the model for the rating asked for.

> **Note: the onnxruntime `LICENSE` and `ThirdPartyNotices.txt` files are still to be added** to `vendor/onnxruntime-web/` (and shipped
> with the app's licences). See the To do under Runtime below.

## Models (`models/`): GPL-3.0-or-later

Maia chess networks by the CSSLab (University of Toronto; McIlroy-Young, Sen, Kleinberg, Anderson, "Aligning
Superhuman AI with Human Behavior: Chess as a Model System", KDD 2020). Original weights: `maia_weights/maia-<rating>.pb.gz`
in [CSSLab/maia-chess](https://github.com/CSSLab/maia-chess), GPL-3.0.

Downloaded 2026-12-06 from the Hugging Face repo [cstr/maia-chess-onnx-opset15](https://huggingface.co/cstr/maia-chess-onnx-opset15)
(commit `922d3659cdbab3168bb52b06d2a43b41872dd798`, licence tag `gpl-3.0`). Its README says these are exports made with lc0 v0.32.1
(`lc0 leela2onnx --onnx-data-type=f32`) and that the repo's `maia-<rating>-opset15.onnx` files are mis-converted, so the plain
`maia-<rating>.onnx` files were taken. Unmodified. SHA-256 matches the Hugging Face LFS ids.

Input `/input/planes` [1, 112, 8, 8] float32 (lc0 classical planes); outputs `/output/policy` [1, 1858] and `/output/wdl` [1, 3].

| File | Bytes | SHA-256 |
|---|---:|---|
| maia-1100.onnx | 3,483,872 | 27d476fd308b62974f321270e0c4149ebb6c7e381fc796a65d85d92dcab487fa |
| maia-1200.onnx | 3,483,872 | f72bacb6311f7e346a33c8f3c17b6950113cdccdb5462b8466d154f4adf194ad |
| maia-1300.onnx | 3,483,872 | e7eabae14e718ecba1572284fe9c5d1aa095c9eecce4a054d84c1884600eabed |
| maia-1400.onnx | 3,483,872 | bd55ed6a12b4953f807295657f4ee12775923a96580999511863004ab12a0d88 |
| maia-1500.onnx | 3,483,872 | 5dcbcf9badb4202846e1f2fcade9c6d066f175552e74468ecd4c769aa8a16fb9 |
| maia-1600.onnx | 3,483,872 | 3b35c2f77ce4f93170286b87ae5a7fa3a871ac3a7d94ac956105b640440af79e |
| maia-1700.onnx | 3,483,872 | 7090704723221ddbe104bc1a08d9cd1d218235328f5ddfcfa23fde0b193c8155 |
| maia-1800.onnx | 3,483,872 | cbf1e98e02dad263508c3b943361e7e43f0e28e12903ab5db953cded1ab0ebee |
| maia-1900.onnx | 3,483,872 | f72492271f6476cd249546b3d790b35db50107a0623a5a08066bf7b28ea04e72 |

GPL-3.0: the app already ships Stockfish (GPL v3, `vendor/stockfish/Copying.txt`, copied to `dist/app/licenses/`), so the
app as a whole is GPL v3 already; the models add no new kind of obligation. The GPL v3 text that ships is that one.

## Runtime (`vendor/onnxruntime-web/`): MIT

[ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1, Copyright (c) Microsoft Corporation, MIT licence
(the `license` field of its `package.json`, kept here, and the header of `ort.wasm.min.js`). From the npm tarball
`https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz`
(integrity `sha512-5GeH+bWQ+HxM10z7erGlsWqryrwMbSvm/1tkIsKTT48g0fI19VXVVC435t4t7VsPdSQeS7NmuZPXrQ73k82URw==`), `dist/`, unmodified.
Only the plain WebAssembly backend is vendored (no WebGPU/WebGL/JSEP builds).

| File | Bytes | SHA-256 |
|---|---:|---|
| ort.wasm.min.js | 53,796 | b8a78c408c40da65fdc8ba0846f7b2948e92a4c6d6b23cc8e4165e428ad95443 |
| ort-wasm-simd-threaded.mjs | 24,738 | 30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3 |
| ort-wasm-simd-threaded.wasm | 14,848,852 | 4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d |
| package.json | 4,594 | (licence record only; not served) |

**To do:** the npm tarball carries no `LICENSE` or `ThirdPartyNotices.txt` file, and GitHub could not be reached from the
build container. Add `LICENSE` and `ThirdPartyNotices.txt` from the onnxruntime repo at tag `v1.31.1` to `vendor/onnxruntime-web/`
(the MIT licence asks for its notice to ship with copies; the .wasm also compiles in third-party code listed in the notices).
