import { useState, useEffect, useRef, useCallback } from 'react';
// import { createErrflowClient } from 'errflow-js';  // Use this when installed from npm
import { createErrflowClient } from '../../src/index.js';  // Local development import

function App() {
  // Configuration state
  const [config, setConfig] = useState({
    endpoint: 'http://localhost:8000/api/v1/events',
    projectKey: 'demo-web',
    projectSecret: 'demo-secret',
    environment: 'dev',
    release: 'demo-web@0.1.0',
    userId: 'demo-user',
    enabled: true,
    autoBreadcrumbs: true
  });

  // Debug state
  const [lastError, setLastError] = useState(null);
  const [lastResponse, setLastResponse] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);

  // Client ref
  const clientRef = useRef(null);

  // Initialize or reinitialize client when config changes
  useEffect(() => {
    // Shutdown previous client
    if (clientRef.current) {
      clientRef.current.shutdown();
    }

    // Create new client
    clientRef.current = createErrflowClient({
      endpoint: config.endpoint,
      projectKey: config.projectKey,
      projectSecret: config.projectSecret,
      environment: config.environment,
      release: config.release,
      user: { id: config.userId, email: null },
      enabled: config.enabled,
      autoBreadcrumbs: config.autoBreadcrumbs,
      platform: 'react'
    });

    // Cleanup on unmount
    return () => {
      if (clientRef.current) {
        clientRef.current.shutdown();
      }
    };
  }, [config]);

  // Update breadcrumbs display
  const updateBreadcrumbs = useCallback(() => {
    if (clientRef.current) {
      const crumbs = clientRef.current._getBreadcrumbs();
      setBreadcrumbs(crumbs.slice(-10));
    }
  }, []);

  // Handle config changes
  const handleConfigChange = (key, value) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  // Capture error and update UI
  const captureAndUpdate = async (error, scenario) => {
    if (!clientRef.current) return;

    // Note: Click breadcrumbs are now captured automatically!
    // No need for manual: clientRef.current.addBreadcrumb('ui', `clicked ${scenario}`);

    setLastError({
      name: error?.name || 'Error',
      message: error?.message || String(error)
    });

    try {
      const response = await clientRef.current.captureException(error);
      setLastResponse(response);
    } catch (err) {
      setLastResponse({ error: err.message });
    }

    // Small delay to let auto-breadcrumb be recorded
    setTimeout(updateBreadcrumbs, 50);
  };

  // Error scenarios
  const triggerThrowError = () => {
    const error = new Error('Manual throw in click handler');
    captureAndUpdate(error, 'Throw Error');
  };

  const triggerTypeError = () => {
    try {
      const obj = undefined;
      obj.someProperty.nested;
    } catch (error) {
      captureAndUpdate(error, 'TypeError');
    }
  };

  const triggerUnhandledRejection = () => {
    // Click breadcrumb captured automatically
    
    // Create an unhandled rejection
    Promise.reject(new Error('Unhandled promise rejection test'));
    
    setLastError({
      name: 'Error',
      message: 'Unhandled promise rejection test'
    });
    
    // Note: Response will come from global handler
    setTimeout(updateBreadcrumbs, 100);
  };

  const triggerSetTimeoutError = () => {
    // Click breadcrumb captured automatically
    
    setTimeout(() => {
      const error = new Error('Error inside setTimeout');
      // Manually capture since setTimeout errors may not bubble correctly
      captureAndUpdate(error, 'setTimeout error');
    }, 0);
  };

  const triggerFetchError = async () => {
    // Click and fetch breadcrumbs captured automatically
    
    try {
      await fetch('http://invalid-url-that-does-not-exist.local/api');
    } catch (error) {
      captureAndUpdate(error, 'Fetch error');
    }
  };

  const triggerCaptureMessage = async () => {
    if (!clientRef.current) return;

    // Click breadcrumb captured automatically

    setLastError({
      name: 'Message',
      message: 'This is a manually captured message'
    });

    try {
      const response = await clientRef.current.captureMessage(
        'This is a manually captured message',
        { level: 'warn', tags: { source: 'manual' } }
      );
      setLastResponse(response);
    } catch (err) {
      setLastResponse({ error: err.message });
    }

    setTimeout(updateBreadcrumbs, 50);
  };

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="text-center mb-12">
          <h1 className="font-display text-4xl font-bold mb-3">
            <span className="text-gradient">Errflow JS</span>
          </h1>
          <p className="text-gray-400 text-lg">
            Lightweight error tracking for JavaScript and React
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Configuration Panel */}
          <div className="lg:col-span-1">
            <div className="panel">
              <h2 className="font-display text-xl font-semibold mb-6 flex items-center gap-2">
                <svg className="w-5 h-5 text-midnight-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Configuration
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="label">Endpoint</label>
                  <input
                    type="text"
                    className="input-field text-sm"
                    value={config.endpoint}
                    onChange={(e) => handleConfigChange('endpoint', e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Project Key</label>
                  <input
                    type="text"
                    className="input-field"
                    value={config.projectKey}
                    onChange={(e) => handleConfigChange('projectKey', e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Project Secret</label>
                  <input
                    type="password"
                    className="input-field"
                    value={config.projectSecret}
                    onChange={(e) => handleConfigChange('projectSecret', e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Environment</label>
                  <select
                    className="input-field"
                    value={config.environment}
                    onChange={(e) => handleConfigChange('environment', e.target.value)}
                  >
                    <option value="dev">dev</option>
                    <option value="staging">staging</option>
                    <option value="prod">prod</option>
                  </select>
                </div>

                <div>
                  <label className="label">Release</label>
                  <input
                    type="text"
                    className="input-field"
                    value={config.release}
                    onChange={(e) => handleConfigChange('release', e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">User ID</label>
                  <input
                    type="text"
                    className="input-field"
                    value={config.userId}
                    onChange={(e) => handleConfigChange('userId', e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="label mb-0">Enabled</label>
                  <button
                    type="button"
                    onClick={() => handleConfigChange('enabled', !config.enabled)}
                    className={`toggle ${config.enabled ? 'toggle-enabled' : 'toggle-disabled'}`}
                  >
                    <span
                      className={`toggle-knob ${config.enabled ? 'translate-x-6' : 'translate-x-1'}`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="label mb-0">Auto Breadcrumbs</label>
                  <button
                    type="button"
                    onClick={() => handleConfigChange('autoBreadcrumbs', !config.autoBreadcrumbs)}
                    className={`toggle ${config.autoBreadcrumbs ? 'toggle-enabled' : 'toggle-disabled'}`}
                  >
                    <span
                      className={`toggle-knob ${config.autoBreadcrumbs ? 'translate-x-6' : 'translate-x-1'}`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Error Triggers and Debug Panels */}
          <div className="lg:col-span-2 space-y-6">
            {/* Error Trigger Buttons */}
            <div className="panel">
              <h2 className="font-display text-xl font-semibold mb-6 flex items-center gap-2">
                <svg className="w-5 h-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                Error Scenarios
              </h2>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <button onClick={triggerThrowError} className="btn btn-error">
                  Throw Error
                </button>
                <button onClick={triggerTypeError} className="btn btn-error">
                  TypeError
                </button>
                <button onClick={triggerUnhandledRejection} className="btn btn-error">
                  Unhandled Promise
                </button>
                <button onClick={triggerSetTimeoutError} className="btn btn-warning">
                  setTimeout Error
                </button>
                <button onClick={triggerFetchError} className="btn btn-warning">
                  Fetch Invalid URL
                </button>
                <button onClick={triggerCaptureMessage} className="btn btn-info">
                  captureMessage
                </button>
              </div>
            </div>

            {/* Last Error Panel */}
            <div className="panel">
              <h2 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Last Captured Error
              </h2>
              
              {lastError ? (
                <div className="code-block">
                  <div className="text-red-400 font-semibold">{lastError.name}</div>
                  <div className="text-gray-300 mt-1">{lastError.message}</div>
                </div>
              ) : (
                <div className="text-gray-500 text-sm italic">
                  No errors captured yet. Click a button above to trigger an error.
                </div>
              )}
            </div>

            {/* Server Response Panel */}
            <div className="panel">
              <h2 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2" />
                </svg>
                Server Response
              </h2>
              
              {lastResponse ? (
                <div className="code-block">
                  {lastResponse.error ? (
                    <div className="text-red-400">{lastResponse.error}</div>
                  ) : (
                    <pre className="text-emerald-300 whitespace-pre-wrap">
                      {JSON.stringify(lastResponse, null, 2)}
                    </pre>
                  )}
                </div>
              ) : (
                <div className="text-gray-500 text-sm italic">
                  No server response yet. Ensure the backend is running at {config.endpoint}
                </div>
              )}
            </div>

            {/* Breadcrumbs Panel */}
            <div className="panel">
              <h2 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
                Breadcrumbs
                <span className="text-xs text-gray-500 font-normal ml-auto">
                  Last {breadcrumbs.length} of 20
                </span>
              </h2>
              
              {breadcrumbs.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {breadcrumbs.map((crumb, index) => (
                    <div key={index} className="breadcrumb-item">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                        crumb.type === 'error' 
                          ? 'bg-red-500/20 text-red-400' 
                          : crumb.type === 'ui'
                          ? 'bg-blue-500/20 text-blue-400'
                          : 'bg-gray-500/20 text-gray-400'
                      }`}>
                        {crumb.type}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-gray-300 truncate">{crumb.message}</div>
                        <div className="text-xs text-gray-500">
                          {new Date(crumb.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-gray-500 text-sm italic">
                  No breadcrumbs recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-12 text-center text-gray-500 text-sm">
          <p>
            Make sure the Errflow backend is running at{' '}
            <code className="text-midnight-400">http://localhost:8000</code>
          </p>
        </footer>
      </div>
    </div>
  );
}

export default App;

