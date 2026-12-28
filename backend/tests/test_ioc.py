import pytest

from app.ioc import IOC, InvalidIOC, IOCType, parse_ioc


@pytest.mark.parametrize(
    ("raw", "value", "kind"),
    [
        ("185.220.101.1", "185.220.101.1", IOCType.IPV4),
        ("  185[.]220[.]101[.]1 ", "185.220.101.1", IOCType.IPV4),
        ("2001:4860:4860::8888", "2001:4860:4860::8888", IOCType.IPV6),
        ("Evil-Example.COM.", "evil-example.com", IOCType.DOMAIN),
        ("evil[dot]example(.)org", "evil.example.org", IOCType.DOMAIN),
        ("hxxps://evil.example.com/login?x=1", "https://evil.example.com/login?x=1", IOCType.URL),
        ("44D88612FEA8A8F36DE82E1278ABB02F", "44d88612fea8a8f36de82e1278abb02f", IOCType.MD5),
        ("3395856ce81f2b7382dee72602f798b642f14140", "3395856ce81f2b7382dee72602f798b642f14140", IOCType.SHA1),
        (
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
            IOCType.SHA256,
        ),
    ],
)
def test_detects_and_normalises(raw, value, kind):
    ioc = parse_ioc(raw)
    assert (ioc.value, ioc.type) == (value, kind)


@pytest.mark.parametrize("raw", ["10.0.0.5", "192.168.1.1", "127.0.0.1", "::1"])
def test_rejects_private_addresses(raw):
    with pytest.raises(InvalidIOC, match="private or reserved"):
        parse_ioc(raw)


@pytest.mark.parametrize(
    "raw",
    [
        "http://10.0.0.5/admin",
        "hxxp://192.168.1[.]10:8080/login?x=1",
        "https://user:pass@172.16.0.1/",
        "http://evil.example.com@10.0.0.5/",
        "http://10.0.0.5#@evil.example.com/",
        "http://10.0.0.5\\@evil.example.com/",
        "ftp://127.0.0.1./file",
        "http://[::1]:8000/",
        "http://[fe80::1%25eth0]/",
        "http://[::ffff:10.0.0.5]/",
        "http://127.1/",
        "http://2130706433/",
        "http://0x7f000001/",
        "http://%31%30.0.0.5/",
        "http://１０.0.0.5/",
        "http://169.254.169.254/latest/meta-data",
    ],
)
def test_rejects_urls_with_a_private_address(raw):
    with pytest.raises(InvalidIOC, match="private or reserved"):
        parse_ioc(raw)


@pytest.mark.parametrize(
    "raw", ["http://localhost:8000/", "http://fileserver/share", "https://wiki.corp/page", "http://Printer.LOCAL./"]
)
def test_rejects_urls_with_an_internal_host(raw):
    with pytest.raises(InvalidIOC, match="internal host name"):
        parse_ioc(raw)


@pytest.mark.parametrize("raw", ["db.corp.local", "Wiki[.]Corp", "printer.lan.", "app.internal", "nas.home.arpa"])
def test_rejects_internal_domains(raw):
    with pytest.raises(InvalidIOC, match="internal host name"):
        parse_ioc(raw)


@pytest.mark.parametrize("raw", ["corp.example.com", "local.example.org", "notlocal.com", "mycorp.net"])
def test_keeps_public_domains_that_look_internal(raw):
    assert parse_ioc(raw) == IOC(raw, IOCType.DOMAIN)


@pytest.mark.parametrize("raw", ["http://user@/x", "http://[::zz]/", "http://10.0.0.08/", "http://::1/"])
def test_rejects_urls_with_a_broken_host(raw):
    with pytest.raises(InvalidIOC, match="valid host"):
        parse_ioc(raw)


@pytest.mark.parametrize(
    "raw",
    [
        "http://185.220.101.1:8080/drop.exe",
        "http://[2001:4860:4860::8888]/",
        "https://evil.example.com:8443/a@b?next=//x#y",
        "https://localhost.evil.example.com/",
        "https://bücher.example/",
        "http://evil.example.com/%00",
    ],
)
def test_keeps_public_urls_unchanged(raw):
    ioc = parse_ioc(raw)
    assert (ioc.value, ioc.type) == (raw, IOCType.URL)


@pytest.mark.parametrize("raw", ["http://evil.example.com/a\0b", "evil\0.example.com", "http://evil.example.com/\x07"])
def test_rejects_hidden_control_characters(raw):
    with pytest.raises(InvalidIOC, match="control character"):
        parse_ioc(raw)


def test_length_is_limited_in_bytes():
    start = "http://evil.example.com/"  # 24 bytes, so 2,024 are left
    for fits in (start + "a" * 2024, start + "\u0627" * 1012):
        assert parse_ioc(fits).value == fits
    for too_long in (start + "a" * 2025, start + "\u0627" * 1013, start + "\u4e2d" * 1000):
        with pytest.raises(InvalidIOC, match="too long"):
            parse_ioc(too_long)


@pytest.mark.parametrize("raw", ["", "   ", "not an indicator", "1.2.3", "abc123", "localhost"])
def test_rejects_garbage(raw):
    with pytest.raises(InvalidIOC):
        parse_ioc(raw)


@pytest.mark.parametrize(
    ("raw", "value"),
    [
        ("Billing@Acme-Invoices.TEST", "Billing@acme-invoices.test"),
        ("bad[@]evil[.]com", "bad@evil.com"),
        ("bad[at]evil[dot]com", "bad@evil.com"),
    ],
)
def test_reads_email_addresses(raw, value):
    assert parse_ioc(raw) == IOC(value, IOCType.EMAIL)


@pytest.mark.parametrize("raw", ["@evil.com", "a b@evil.com", "a@b@evil.com", ".a@evil.com", "a@localhost", "a@10.0.0.5"])
def test_rejects_broken_email_addresses(raw):
    with pytest.raises(InvalidIOC):
        parse_ioc(raw)


def test_explains_a_wrong_ipv4_address():
    with pytest.raises(InvalidIOC, match="not a valid IPv4 address"):
        parse_ioc("203.0.113.999")
