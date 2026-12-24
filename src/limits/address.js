const IPV6_GROUPS = 8;
const NETWORK_GROUPS = 4;

/** One connection gets a whole /64 of IPv6 addresses, so the first half of the address stands for its owner. */
const ipv6Network = (address) => {
  const [head, tail] = address.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(IPV6_GROUPS - head.length - tail.length).fill('0'), ...tail] : head;
  return groups.slice(0, NETWORK_GROUPS).map((group) => Number.parseInt(group, 16).toString(16)).join(':');
};

/** Who a request counts against. Phones of one operator can share an address, so the limits on it are loose. */
export const visitorAddress = (request) => {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  return address.includes(':') ? ipv6Network(address) : address;
};
