% ITCT Lab, Expt 6: BCH (15,7) code, g(x) = x^8 + x^7 + x^6 + x^4 + 1
% Runs in Octave or MATLAB with no extra packages. Decoding uses a syndrome table,
% which is fine for a short code; the simulator also shows algebraic decoding.
1; % script file that also defines functions

function r = gf2_rem(a, g)
  % Remainder of a(x) / g(x) over GF(2), highest power first
  r = a;
  for i = 1:numel(r) - numel(g) + 1
    if r(i)
      r(i:i+numel(g)-1) = xor(r(i:i+numel(g)-1), g);   %[blank: xor(r(i:i+numel(g)-1), g)]
    end
  end
  r = r(end-numel(g)+2:end);
end

function key = as_key(v)
  key = sprintf('%d', v);
end

% Main program
g = [1 1 1 0 1 0 0 0 1];
m = [1 0 1 1 0 0 1];
c = [m gf2_rem([m zeros(1, 8)], g)];   % systematic: message then remainder %[blank: zeros(1, 8)]
fprintf('Codeword: %s\n', sprintf('%d', c));

% Syndrome table for every pattern of 1 or 2 errors
table = containers.Map();
for i = 1:15
  for j = i:15
    e = zeros(1, 15); e(i) = 1; e(j) = 1;
    table(as_key(gf2_rem(e, g))) = e;
  end
end
fprintf('Table holds %d syndromes for 120 patterns\n', table.Count);

r = c; r([2 11]) = 1 - r([2 11]);      % two errors
s = gf2_rem(r, g);                     % syndrome = remainder of r(x) / g(x) %[blank: gf2_rem(r, g)]
if any(s)
  r = xor(r, table(as_key(s)));
end
fprintf('Corrected: %s, matches: %d\n', sprintf('%d', r), isequal(double(r), c));
