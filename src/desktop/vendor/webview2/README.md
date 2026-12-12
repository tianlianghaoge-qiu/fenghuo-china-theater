# WebView2 SDK (vendored)

These DLLs are the Microsoft Edge WebView2 SDK managed assemblies and native
loader used by the Windows desktop shell:

- `Microsoft.Web.WebView2.Core.dll`
- `Microsoft.Web.WebView2.WinForms.dll`
- `WebView2Loader.dll`

They are build/runtime dependencies of `Program.cs` and are not part of the
game's source license. See Microsoft's WebView2 SDK license terms.

For a fresh machine, install the **WebView2 Runtime**:
<https://developer.microsoft.com/microsoft-edge/webview2/>

The desktop build copies these DLLs into `src/desktop/`; generated copies are
ignored by git.
