"""Well-known addresses where weak warnings are almost always wrong. See "Known safe addresses" in the README.

We wrote this list by hand. It is not a copy of a popularity list: those also contain bad sites.
Leave out link shorteners and sites that only host other people's files.
"""

import re

from app.ioc import IOC, IP_TYPES, IOCType

# Public DNS servers, from each operator's own published addresses.
_DNS_SERVERS = frozenset(
    """
    8.8.8.8 8.8.4.4 2001:4860:4860::8888 2001:4860:4860::8844
    1.1.1.1 1.0.0.1 1.1.1.2 1.0.0.2 1.1.1.3 1.0.0.3
    2606:4700:4700::1111 2606:4700:4700::1001 2606:4700:4700::1112 2606:4700:4700::1002
    2606:4700:4700::1113 2606:4700:4700::1003
    9.9.9.9 149.112.112.112 9.9.9.10 149.112.112.10 2620:fe::fe 2620:fe::9 2620:fe::10 2620:fe::fe:10
    208.67.222.222 208.67.220.220 208.67.222.220 208.67.220.222
    2620:119:35::35 2620:119:53::53 2620:0:ccc::2 2620:0:ccd::2
    """.split()
)

_DOMAINS = frozenset(
    """
    google.com youtube.com gmail.com dns.google android.com gstatic.com
    microsoft.com office.com live.com outlook.com bing.com windows.com windowsupdate.com skype.com
    apple.com icloud.com amazon.com facebook.com instagram.com whatsapp.com whatsapp.net messenger.com
    x.com twitter.com linkedin.com reddit.com tiktok.com snapchat.com pinterest.com telegram.org discord.com
    chatgpt.com openai.com claude.ai anthropic.com perplexity.ai huggingface.co
    github.com gitlab.com stackoverflow.com npmjs.com pypi.org python.org nodejs.org docker.com ubuntu.com debian.org
    kaggle.com cloudflare.com quad9.net opendns.com cisco.com oracle.com ibm.com intel.com nvidia.com dell.com hp.com
    adobe.com zoom.us slack.com notion.so figma.com canva.com dropbox.com spotify.com netflix.com
    yahoo.com duckduckgo.com wikipedia.org wikimedia.org mozilla.org firefox.com
    paypal.com visa.com mastercard.com ebay.com aliexpress.com daraz.pk
    bbc.com cnn.com nytimes.com
    virustotal.com abuseipdb.com shodan.io urlscan.io ipinfo.io abuse.ch mitre.org nist.gov cisa.gov
    """.split()
)

_HOME_PAGE = re.compile(r"https?://([a-z0-9.-]+)/?", re.IGNORECASE)


def is_known_safe(ioc: IOC) -> bool:
    """True for a listed DNS server, a listed domain with or without www., or the home page of one of them.

    Other subdomains and full links are never trusted, because attackers put pages on sites like
    sites.google.com and files on sites like github.com.
    """
    if ioc.type in IP_TYPES:
        return ioc.value in _DNS_SERVERS
    if ioc.type == IOCType.DOMAIN:
        return ioc.value.removeprefix("www.") in _DOMAINS
    if ioc.type == IOCType.URL and (page := _HOME_PAGE.fullmatch(ioc.value)):
        host = page[1].lower()
        return host in _DNS_SERVERS or host.removeprefix("www.") in _DOMAINS
    return False
