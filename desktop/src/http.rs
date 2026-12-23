use reqwest::ClientBuilder;

#[cfg(target_os = "android")]
fn android_root_certificates() -> Vec<reqwest::Certificate> {
    webpki_root_certs::TLS_SERVER_ROOT_CERTS
        .iter()
        .filter_map(|der| reqwest::Certificate::from_der(der.as_ref()).ok())
        .collect()
}

pub fn configure_client(builder: ClientBuilder) -> ClientBuilder {
    #[cfg(target_os = "android")]
    {
        return builder.tls_certs_only(android_root_certificates());
    }

    #[cfg(not(target_os = "android"))]
    builder
}

pub fn client_builder() -> ClientBuilder {
    configure_client(reqwest::Client::builder())
}
