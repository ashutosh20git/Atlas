% ITCT Lab, Expt 5: Convolutional code (rate 1/2, K = 3, generators 7 and 5) and Viterbi decoding
% Runs in Octave or MATLAB with no extra packages.
1; % script file that also defines a function

function [out, next] = branch(state, u)
  % state = 2*s1 + s2, where s1 is the latest input bit
  s1 = bitshift(state, -1); s2 = bitand(state, 1);
  out = [mod(u + s1 + s2, 2), mod(u + s2, 2)];   % generators 111 and 101
  next = 2 * u + s1;
end

% Main program
msg = [1 0 1 1];
u = [msg 0 0];                         % two zero tail bits return the encoder to 00
state = 0; code = [];
for k = 1:numel(u)
  [out, state] = branch(state, u(k));
  code = [code out];
end
fprintf('Encoded: %s\n', num2str(code));

r = code; r([3 8]) = 1 - r([3 8]);     % flip the 3rd and 8th bits
fprintf('Received: %s\n', num2str(r));

pm = [0 Inf Inf Inf];                  % path metric of states 00 01 10 11
prev = zeros(numel(u), 4); bit = zeros(numel(u), 4);
for t = 1:numel(u)
  rx = r(2*t-1:2*t);
  newpm = Inf(1, 4);
  inputs = 0:1; if t > numel(msg), inputs = 0; end
  for s = 0:3
    if isinf(pm(s+1)), continue; end
    for b = inputs
      [out, nx] = branch(s, b);
      m = pm(s+1) + sum(out ~= rx);    % add the Hamming distance %[blank: sum(out ~= rx)]
      if m < newpm(nx+1)               % keep the smaller metric (compare, select) %[blank: m < newpm(nx+1)]
        newpm(nx+1) = m; prev(t, nx+1) = s; bit(t, nx+1) = b;
      end
    end
  end
  pm = newpm;
end

s = 0; decoded = zeros(1, numel(u));   % trace back from state 00
for t = numel(u):-1:1
  decoded(t) = bit(t, s+1);
  s = prev(t, s+1);                    %[blank: prev(t, s+1)]
end
fprintf('Decoded: %s, path metric %d\n', num2str(decoded(1:numel(msg))), pm(1));
