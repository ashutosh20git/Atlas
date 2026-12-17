% ITCT Lab, Expt 2: Discrete memoryless channel
% Runs in Octave or MATLAB with no extra packages.
1; % script file that also defines a function

function H = entropy_bits(p)
  p = p(p > 0);                        % 0 log 0 is taken as 0
  H = -sum(p .* log2(p));
end

% Main program
px = [0.6 0.4];                        % source probabilities P(x1), P(x2)
Pyx = [0.8 0.2;                        % channel matrix, row i = P(y | x_i)
       0.3 0.7];
assert(all(abs(sum(Pyx, 2) - 1) < 1e-12), 'Each channel row must add up to 1');

Pxy = diag(px) * Pyx;                  % joint probabilities P(x, y) %[blank: diag(px) * Pyx]
py = sum(Pxy, 1);                      % output probabilities P(y) %[blank: sum(Pxy, 1)]

HX = entropy_bits(px);
HY = entropy_bits(py);
HXY = entropy_bits(Pxy(:));
HYgX = HXY - HX;                       % noise entropy H(Y|X)
HXgY = HXY - HY;                       % equivocation H(X|Y) %[blank: HXY - HY]
I = HX - HXgY;                         % mutual information

fprintf('P(y) = %s\n', mat2str(py, 4));
fprintf('H(X) = %.4f  H(Y) = %.4f  H(X,Y) = %.4f\n', HX, HY, HXY);
fprintf('H(Y|X) = %.4f  H(X|Y) = %.4f  I(X;Y) = %.4f bits\n', HYgX, HXgY, I);
