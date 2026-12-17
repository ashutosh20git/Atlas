% ITCT Lab, Expt 4: (7,4) cyclic encoder with shift registers, g(x) = x^3 + x + 1
% Runs in Octave or MATLAB with no extra packages.

% Main program
m = [1 1 0 1];                         % message, highest power first
s = [0 0 0];                           % registers s0 s1 s2
fprintf('Clock  input  feedback  s0 s1 s2\n');
for k = 1:numel(m)
  f = xor(m(k), s(3));                 % feedback = input XOR s2 %[blank: s(3)]
  s = [f, xor(s(1), f), s(2)];         % s0 <- f, s1 <- s0 XOR f, s2 <- s1 %[blank: xor(s(1), f)]
  fprintf('%5d  %5d  %8d   %d  %d  %d\n', k, m(k), f, s);
end
parity = fliplr(s);                    % read out as s2 s1 s0 %[blank: fliplr(s)]
c = [m parity];
fprintf('Parity %s, codeword %s\n', num2str(parity), num2str(c));

% Check: the codeword divided by g(x) leaves no remainder
[~, rem] = deconv(c, [1 0 1 1]);
assert(all(mod(rem, 2) == 0));
