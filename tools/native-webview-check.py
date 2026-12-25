#!/usr/bin/env python3
"""Check the upstream Remote UI WebView ABI and entity/device features."""
import ctypes
import os
import sys

library = sys.argv[1] if len(sys.argv) > 1 else "libucwebview.so.1"
try:
    lib = ctypes.CDLL(library, mode=os.RTLD_NOW | os.RTLD_LOCAL)
    lib.uc_webview_api_version.restype = ctypes.c_int
    if lib.uc_webview_api_version() != 1:
        raise RuntimeError("libucwebview ABI version 1 required")
    # Remote UI v0.89.0 uses these optional ABI-1 additions for entity auth,
    # cookies, TLS and website settings. A placeholder is not feature parity.
    required = (
        "uc_webview_new_sized", "uc_webview_request_reply",
        "uc_webview_request_auth", "uc_webview_set_origin_headers",
        "uc_webview_set_user_agent", "uc_webview_global_set_cookies",
        "uc_webview_global_allow_certificate",
        "uc_webview_global_set_tls_errors_policy",
        "uc_webview_global_set_color_scheme", "uc_webview_global_clear_data",
        "uc_webview_global_init", "uc_webview_new",
    )
    missing = [name for name in required if not hasattr(lib, name)]
    if missing:
        raise RuntimeError("Missing WebView symbols: " + ", ".join(missing))
    # Optional since library 0.11.0, only for logs.
    version = "older than 0.11.0"
    if hasattr(lib, "uc_webview_library_version"):
        lib.uc_webview_library_version.restype = ctypes.c_char_p
        version = lib.uc_webview_library_version().decode("utf-8", "replace")
except (OSError, AttributeError, RuntimeError) as error:
    print("Native WebView unavailable: " + str(error), file=sys.stderr)
    sys.exit(1)
print("Native WebView ABI-1 and v0.8.0 feature symbols available (library " + version + ").")
