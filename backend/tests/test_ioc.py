import pytest

from app.ioc import InvalidIOC, IOCType, parse_ioc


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


@pytest.mark.parametrize("raw", ["", "   ", "not an indicator", "1.2.3", "abc123", "localhost"])
def test_rejects_garbage(raw):
    with pytest.raises(InvalidIOC):
        parse_ioc(raw)
